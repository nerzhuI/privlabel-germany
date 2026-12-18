"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, createSessionToken } from "@/lib/adminAuth";
import { currentAdmin, ensureDefaultAdmin, requireAdmin, requireAdminRole } from "@/lib/adminSession";
import { db, logEvent } from "@/lib/db";
import {
  applyDhlImportResult,
  clearDhlRejection,
  commitBatch,
  createBatch,
  matchDhlImportResult,
  removeFromBatch,
  saveBatchPdf,
} from "@/lib/batches";
import { attachManualLabel, fulfill, markPaidAndFulfill, normalizeShipmentNo } from "@/lib/fulfillment";
import { recordProbe } from "@/lib/traffic";
import { createVoucher, revokeVoucher } from "@/lib/vouchers";
import { audit, auditFailedLogin, auditThrottled } from "@/lib/audit";
import { dummyVerify, hashPassword, normalizeUsername, passwordProblem, verifyPassword } from "@/lib/password";
import { clientIp, hit, reset } from "@/lib/rateLimit";
import { ADMIN_EVENT_KEYS, type AdminEvent, mailCustomerSupportReply, sendTestMail } from "@/lib/notify";
import { getShippingProviderById } from "@/lib/shipping";

// Server Actions sind eigene, öffentlich aufrufbare Endpunkte: Jede Aktion prüft die Sitzung selbst (requireAdmin),
// unabhängig von Middleware und Layout.

async function setSessionCookie(userId: string, version: number) {
  const { token, maxAge } = await createSessionToken(userId, version);
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export type FormState = { error?: string; ok?: string };

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase().slice(0, 64);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();

  // Brute-Force bremsen: pro IP und pro Benutzername (IP allein ist ohne Proxy fälschbar)
  const byIp = hit(`login-ip:${ip}`, 20, 15 * 60_000);
  const byUser = hit(`login-user:${username}`, 10, 15 * 60_000);
  if (!byIp.ok || !byUser.ok) {
    const min = Math.ceil(Math.max(byIp.ok ? 0 : byIp.retryAfterSec, byUser.ok ? 0 : byUser.retryAfterSec) / 60);
    recordProbe("login-lock", `Benutzer ${JSON.stringify(username)}${byIp.ok ? "" : " (zu viele Versuche von einer Adresse)"}`);
    auditThrottled(`lock:${username}`, "LOGIN_LOCKED", username || null, byIp.ok ? "zu viele Fehlversuche für diesen Benutzernamen" : "zu viele Versuche von einer Adresse");
    return { error: `Zu viele Versuche. Bitte in ${min} Minuten erneut versuchen.` };
  }

  await ensureDefaultAdmin();
  const user = await db.adminUser.findUnique({ where: { username } });
  // Bei unbekanntem Namen trotzdem rechnen, damit die Antwortzeit nicht verrät, ob es ihn gibt
  const ok = user ? await verifyPassword(password, user.passwordHash) : await dummyVerify(password);
  if (!user || !ok) {
    recordProbe("admin-login", `Benutzer ${JSON.stringify(username)}${user ? "" : " (existiert nicht)"}`);
    auditFailedLogin(username, user ? "falsches Passwort" : "Benutzer existiert nicht");
    return { error: "Benutzername oder Passwort falsch" };
  }

  reset(`login-user:${username}`);
  await db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await setSessionCookie(user.id, user.sessionVersion);
  await audit(user.username, "LOGIN_OK");
  redirect(user.mustChangePassword ? "/admin/passwort" : "/admin");
}

export async function logout() {
  const me = await currentAdmin();
  if (me) await audit(me.username, "LOGOUT");
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

/** Eigenes Passwort ändern. Meldet alle anderen Sitzungen dieses Benutzers ab. */
export async function changeOwnPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireAdmin({ allowPasswordChange: true });
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!hit(`pwchange:${user.id}`, 10, 15 * 60_000).ok) return { error: "Zu viele Versuche. Bitte später erneut versuchen." };
  if (!(await verifyPassword(current, user.passwordHash))) return { error: "Aktuelles Passwort ist falsch" };
  if (next !== confirm) return { error: "Die neuen Passwörter stimmen nicht überein" };
  if (next === current) return { error: "Das neue Passwort muss sich vom alten unterscheiden" };
  const problem = passwordProblem(next, user.username);
  if (problem) return { error: problem };

  const updated = await db.adminUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  // Diese Sitzung mit der neuen Version weiterführen, alle anderen sind damit abgemeldet
  await setSessionCookie(updated.id, updated.sessionVersion);
  await audit(user.username, "PASSWORD_CHANGED", "alle anderen Sitzungen abgemeldet");
  redirect("/admin");
}

// ---------- Benachrichtigungen (E-Mail-Verteiler) ----------

const recipientEmail = z.email("Bitte eine gültige E-Mail-Adresse angeben").max(200);

function eventsFrom(formData: FormData): string {
  return formData
    .getAll("events")
    .map(String)
    .filter((e): e is AdminEvent => (ADMIN_EVENT_KEYS as string[]).includes(e))
    .join(",");
}

/** Verteiler-Eintrag anlegen (ohne id) oder ändern (mit id). */
export async function saveRecipient(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const parsed = recipientEmail.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ungültige E-Mail" };
  const email = parsed.data;
  const events = eventsFrom(formData);
  const active = formData.get("active") === "on";

  const clash = await db.notificationRecipient.findUnique({ where: { email } });
  if (clash && clash.id !== id) return { error: "Diese Adresse steht schon im Verteiler" };
  if (id) {
    await db.notificationRecipient.update({ where: { id }, data: { email, events, active } });
    await audit(me.username, "RECIPIENTS_CHANGED", `${email}: ${active ? "aktiv" : "pausiert"}, ${events || "keine Ereignisse"}`);
  } else {
    if ((await db.notificationRecipient.count()) >= 50) return { error: "Höchstens 50 Einträge" };
    await db.notificationRecipient.create({ data: { email, events, active: true } });
    await audit(me.username, "RECIPIENTS_CHANGED", `${email} hinzugefügt: ${events || "keine Ereignisse"}`);
  }
  revalidatePath("/admin/benachrichtigungen");
  return { ok: id ? "Gespeichert" : `${email} hinzugefügt` };
}

export async function deleteRecipient(formData: FormData) {
  const me = await requireAdmin();
  const gone = await db.notificationRecipient.delete({ where: { id: String(formData.get("id") ?? "") } }).catch(() => null);
  if (gone) await audit(me.username, "RECIPIENTS_CHANGED", `${gone.email} entfernt`);
  revalidatePath("/admin/benachrichtigungen");
}

export async function sendTestMailAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = recipientEmail.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { error: "Bitte eine gültige E-Mail-Adresse angeben" };
  if (!hit(`testmail:${me.id}`, 10, 60 * 60_000).ok) return { error: "Zu viele Testmails, bitte später erneut" };
  const r = await sendTestMail(parsed.data);
  if (r.status === "sent") return { ok: `Testmail an ${parsed.data} verschickt. Bitte auch im Spam-Ordner nachsehen.` };
  if (r.status === "skipped") return { error: "Kein SMTP eingerichtet (SMTP_HOST und MAIL_FROM in der .env), es wurde nichts verschickt." };
  return { error: `Versand fehlgeschlagen: ${r.error}` };
}

/** Neuen Admin anlegen. Er muss sein Startpasswort beim ersten Login ändern. */
export async function createAdminUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdminRole();
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");
  if (!username) return { error: "Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Bindestrich, Unterstrich" };
  const problem = passwordProblem(password, username);
  if (problem) return { error: `Startpasswort: ${problem}` };
  if (await db.adminUser.findUnique({ where: { username } })) return { error: "Diesen Benutzernamen gibt es schon" };

  const isAdmin = formData.get("isAdmin") === "on";
  await db.adminUser.create({ data: { username, passwordHash: await hashPassword(password), mustChangePassword: true, isAdmin } });
  await audit(me.username, "USER_CREATED", `${username}${isAdmin ? " (Admin-Rolle)" : ""}`);
  revalidatePath("/admin/benutzer");
  return { ok: `Benutzer „${username}“ angelegt. Das Startpasswort muss beim ersten Login geändert werden.` };
}

/** Passwort eines anderen Admins neu setzen (z. B. vergessen). Meldet ihn überall ab. */
export async function resetAdminPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdminRole();
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  const target = await db.adminUser.findUnique({ where: { id } });
  if (!target) return { error: "Benutzer nicht gefunden" };
  if (target.id === me.id) return { error: "Dein eigenes Passwort änderst du unter „Passwort ändern“" };
  const problem = passwordProblem(password, target.username);
  if (problem) return { error: problem };

  await db.adminUser.update({
    where: { id },
    data: { passwordHash: await hashPassword(password), mustChangePassword: true, sessionVersion: { increment: 1 } },
  });
  await audit(me.username, "USER_PASSWORD_RESET", target.username);
  revalidatePath("/admin/benutzer");
  return { ok: `Neues Startpasswort für „${target.username}“ gesetzt. Es muss beim nächsten Login geändert werden.` };
}

/** Admin löschen. Nicht sich selbst und nicht den letzten. */
export async function deleteAdminUser(formData: FormData) {
  const me = await requireAdminRole();
  const id = String(formData.get("id") ?? "");
  if (id === me.id) return;
  if ((await db.adminUser.count()) <= 1) return;
  const victim = await db.adminUser.findUnique({ where: { id } });
  if (!victim || (victim.isAdmin && (await db.adminUser.count({ where: { isAdmin: true } })) <= 1)) return;
  const target = await db.adminUser.delete({ where: { id } }).catch(() => null);
  if (target) await audit(me.username, "USER_DELETED", target.username);
  revalidatePath("/admin/benutzer");
}

/** Admin-Rolle vergeben oder entziehen. Nicht sich selbst (sonst sperrt man sich aus) und nie dem letzten Admin. */
export async function setUserRole(formData: FormData) {
  const me = await requireAdminRole();
  const id = String(formData.get("id") ?? "");
  const isAdmin = formData.get("isAdmin") === "true";
  if (id === me.id) return;
  const target = await db.adminUser.findUnique({ where: { id } });
  if (!target || target.isAdmin === isAdmin) return;
  if (!isAdmin && (await db.adminUser.count({ where: { isAdmin: true } })) <= 1) return;
  // Die Rolle wird bei jeder Seite und Aktion aus der Datenbank gelesen: wirkt sofort, ohne Abmelden
  await db.adminUser.update({ where: { id }, data: { isAdmin } });
  await audit(me.username, "USER_ROLE", `${target.username}: Admin-Rolle ${isAdmin ? "gegeben" : "entzogen"}`);
  revalidatePath("/admin/benutzer");
}

/** Sendung für eine fehlgeschlagene Bestellung erneut erstellen. */
export async function retryFulfillment(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("id"));
  const updated = await db.order.updateMany({ where: { id, status: "FAILED" }, data: { status: "PAID" } });
  if (updated.count > 0) {
    await logEvent(id, "ADMIN_RETRY");
    await audit(me.username, "ORDER_RETRY", id);
    await fulfill(id);
  }
  revalidatePath(`/admin/orders/${id}`);
}

/**
 * Nur für Tests (Admin-Rolle): unbezahlte Bestellung ohne echte Zahlung auf "bezahlt" setzen.
 * Danach derselbe Ablauf wie bei einer echten Zahlung; im Protokoll steht, wer es war.
 */
export async function markPaidForTest(formData: FormData) {
  const me = await requireAdminRole();
  const id = String(formData.get("id"));
  const order = await db.order.findUnique({ where: { id }, select: { status: true } });
  if (order?.status === "PENDING_PAYMENT") {
    await logEvent(id, "ADMIN_MARKED_PAID", { by: me.username });
    await audit(me.username, "ORDER_MARKED_PAID", id);
    await markPaidAndFulfill(id, `TEST-${me.username}`);
  }
  revalidatePath(`/admin/orders/${id}`);
}

export type VoucherFormState = { error?: string; code?: string; amount?: string };

/** Guthaben-Code von Hand erstellen (Kulanz, Erstattung). Nur Admin-Rolle; der Code wird nur einmal angezeigt. */
export async function createVoucherAction(_prev: VoucherFormState, formData: FormData): Promise<VoucherFormState> {
  const me = await requireAdminRole();
  const euros = Number(String(formData.get("euros") ?? "").replace(",", "."));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 100);
  if (!Number.isFinite(euros) || euros < 1 || euros > 500) return { error: "Betrag zwischen 1 und 500 €" };
  if (!reason) return { error: "Bitte einen Grund angeben (steht im Protokoll)" };
  const cents = Math.round(euros * 100);
  const code = await createVoucher(cents);
  await audit(me.username, "VOUCHER_CREATED", `${(cents / 100).toFixed(2).replace(".", ",")} €: ${reason}`);
  revalidatePath("/admin/guthaben");
  return { code, amount: (cents / 100).toFixed(2).replace(".", ",") };
}

/** Bestellung stornieren, bei vorhandener Sendung auch bei DHL. */
export async function cancelOrder(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("id"));
  const order = await db.order.findUniqueOrThrow({ where: { id } });

  if (order.status === "CANCELLED") return;

  if (order.shipmentNo && order.shippingProvider) {
    try {
      await getShippingProviderById(order.shippingProvider).cancelShipment(order.shipmentNo);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await logEvent(id, "ADMIN_CANCEL_FAILED", { message });
      await db.order.update({ where: { id }, data: { errorMessage: `Storno fehlgeschlagen: ${message}` } });
      revalidatePath(`/admin/orders/${id}`);
      return;
    }
  }

  // Mit Guthaben bezahlt: Betrag als neuen Code gutschreiben (erscheint auf der Bestellseite des Kunden).
  // Guthaben-Kauf storniert (z. B. Rückbuchung bei PayPal): ausgegebenen Code ungültig machen.
  const creditCode = order.paymentProvider === "voucher" && !order.creditCode ? await createVoucher(order.priceCents) : order.creditCode;
  if (order.voucherCode) await revokeVoucher(order.voucherCode);
  await db.order.update({ where: { id }, data: { status: "CANCELLED", errorMessage: null, creditCode } });
  await logEvent(id, "ADMIN_CANCELLED", { shipmentNo: order.shipmentNo, credit: creditCode ? "neuer Guthaben-Code" : undefined, revoked: order.voucherCode ? true : undefined });
  await audit(me.username, "ORDER_CANCELLED", id);
  revalidatePath(`/admin/orders/${id}`);
}

export type LabelFormState = { error?: string; ok?: boolean };

/** Von Hand gekauftes Label (PDF/Bild) + Sendungsnummer hochladen und für den Kunden freigeben. */
export async function uploadLabel(_prev: LabelFormState, formData: FormData): Promise<LabelFormState> {
  const me = await requireAdmin();
  const id = String(formData.get("id"));
  const rawNo = String(formData.get("shipmentNo") ?? "").trim();
  const shipmentNo = rawNo ? normalizeShipmentNo(rawNo) : null;
  if (rawNo && !shipmentNo) return { error: "Sendungsnummer prüfen (8–40 Buchstaben/Ziffern)" };

  const f = formData.get("label");
  const file =
    f instanceof File && f.size > 0 ? { bytes: Buffer.from(await f.arrayBuffer()), type: f.type } : undefined;

  try {
    await attachManualLabel(id, shipmentNo, file);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }

  await audit(me.username, "LABEL_UPLOADED", `${id}${file ? " · Datei" : ""}${shipmentNo ? " · Sendungsnummer" : ""}`);
  const order = await db.order.findUnique({ where: { id }, select: { publicToken: true } });
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  if (order) revalidatePath(`/order/${order.publicToken}`);
  return { ok: true };
}

// ---------- Sammelaufträge (CSV-Import DHL Online Frankierung) ----------

export async function createBatchAction(formData: FormData) {
  await requireAdmin();
  const kind = formData.get("kind") === "LETTER" ? "LETTER" : "PARCEL";
  const id = await createBatch(kind);
  revalidatePath("/admin/batches");
  redirect(id ? `/admin/batches/${id}` : "/admin/batches");
}

export async function uploadBatchPdf(_prev: LabelFormState, formData: FormData): Promise<LabelFormState> {
  await requireAdmin();
  const id = String(formData.get("id"));
  const f = formData.get("pdf");
  if (!(f instanceof File) || f.size === 0) return { error: "Bitte das PDF von DHL auswählen" };
  if (f.size > 30 * 1024 * 1024) return { error: "Datei ist größer als 30 MB" };
  try {
    await saveBatchPdf(id, Buffer.from(await f.arrayBuffer()));
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  revalidatePath(`/admin/batches/${id}`);
  return { ok: true };
}

export type BatchCommitState = { error?: string; done?: number; errors?: string[] };

/** Zuordnung Seite → Bestellung bestätigen und alle Labels auf einmal freigeben. */
export async function commitBatchAction(_prev: BatchCommitState, formData: FormData): Promise<BatchCommitState> {
  const me = await requireAdmin();
  const id = String(formData.get("id"));
  const assignments: { orderId: string; page: number; shipmentNo: string | null }[] = [];
  const problems: string[] = [];
  for (const orderId of formData.getAll("orderId").map(String)) {
    if (formData.get(`use_${orderId}`) !== "on") continue;
    const page = Number(formData.get(`page_${orderId}`));
    const raw = String(formData.get(`no_${orderId}`) ?? "").trim();
    const shipmentNo = raw ? normalizeShipmentNo(raw) : null;
    const optional = formData.get(`opt_${orderId}`) === "1";
    const pos = String(formData.get(`pos_${orderId}`) ?? "?");
    if (!Number.isInteger(page) || page < 1) problems.push(`Pos. ${pos}: Seite fehlt`);
    else if (raw && !shipmentNo) problems.push(`Pos. ${pos}: Sendungsnummer ungültig`);
    else if (!shipmentNo && !optional) problems.push(`Pos. ${pos}: Sendungsnummer fehlt`);
    else assignments.push({ orderId, page, shipmentNo });
  }
  if (problems.length) return { error: "Bitte prüfen:", errors: problems };
  if (!assignments.length) return { error: "Keine Bestellung ausgewählt" };

  let result;
  try {
    result = await commitBatch(id, assignments);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  await audit(me.username, "BATCH", `Sammelauftrag ${id}: ${result.done} Labels freigegeben`);
  revalidatePath(`/admin/batches/${id}`);
  revalidatePath("/admin/batches");
  revalidatePath("/admin");
  return { done: result.done, errors: result.errors, error: result.errors.length ? "Nicht alles hat geklappt:" : undefined };
}

export type DhlResultState = {
  error?: string;
  preview?: { imported: string[]; rejected: string[]; unmatched: string[]; problems: string[] };
  applied?: { removed: number; kept: number };
  text?: string;
};

/** DHL-Importergebnis einfügen: erst Vorschau, nach Bestätigung abgelehnte Bestellungen rausnehmen. */
export async function dhlResultAction(_prev: DhlResultState, formData: FormData): Promise<DhlResultState> {
  await requireAdmin();
  const id = String(formData.get("id"));
  const text = String(formData.get("result") ?? "").slice(0, 200_000);
  if (!text.trim()) return { error: "Bitte das Ergebnis von der DHL-Seite einfügen" };
  const label = (o: { recipientJson: string; batchPos: number | null }) => {
    const r = JSON.parse(o.recipientJson) as { name: string; postalCode: string; city: string };
    return `Pos. ${o.batchPos}: ${r.name}, ${r.postalCode} ${r.city}`;
  };
  try {
    if (formData.get("apply") !== "1") {
      const m = await matchDhlImportResult(id, text);
      return {
        text,
        preview: {
          imported: m.imported.map(label),
          rejected: m.rejected.map(label),
          unmatched: m.unmatched.map((e) => `${e.name}, ${e.plz}`),
          problems: m.problems,
        },
      };
    }
    const applied = await applyDhlImportResult(id, text);
    revalidatePath(`/admin/batches/${id}`);
    revalidatePath("/admin/batches");
    revalidatePath("/admin");
    return { applied };
  } catch (err) {
    return { text, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function clearRejectionAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  await clearDhlRejection(id);
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
}

export async function removeFromBatchAction(formData: FormData) {
  await requireAdmin();
  const orderId = String(formData.get("removeId"));
  const batchId = String(formData.get("id"));
  await removeFromBatch(orderId);
  revalidatePath(`/admin/batches/${batchId}`);
  revalidatePath("/admin/batches");
}

export async function addNote(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  if (note) await logEvent(id, "ADMIN_NOTE", { note });
  revalidatePath(`/admin/orders/${id}`);
}

/** Antwort des Supports auf eine Anfrage. */
export async function adminReplyTicket(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const body = String(formData.get("message") ?? "").trim().slice(0, 4000);
  const close = formData.get("close") === "on";
  if (!body) return;

  const ticket = await db.supportTicket.update({
    where: { id },
    data: {
      status: close ? "CLOSED" : "ANSWERED",
      messages: { create: { author: "ADMIN", body } },
    },
    include: { order: true },
  });
  if (ticket.orderId) await logEvent(ticket.orderId, "ADMIN_SUPPORT_REPLY", { ticketId: id });
  mailCustomerSupportReply(ticket);

  revalidatePath(`/admin/support/${id}`);
  revalidatePath(`/support/${ticket.publicToken}`);
  if (ticket.order) revalidatePath(`/order/${ticket.order.publicToken}`);
}

export async function setTicketStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  if (!["OPEN", "CLOSED"].includes(status)) return;
  await db.supportTicket.update({ where: { id }, data: { status } });
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
}
