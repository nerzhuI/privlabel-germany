import type { Order, SupportTicket } from "@prisma/client";
import { db, logEvent } from "./db";
import { type Mail, sendInBackground, sendMail } from "./mail";
import { buyInfo, formatPrice, getProduct, trackingUrl } from "./products";
import { deletionDate } from "./retentionRules";

// Alle E-Mails des Shops an einer Stelle:
//  - an Kunden (nur wenn sie eine E-Mail angegeben haben): Zahlung eingegangen, Label fertig, Support-Antwort
//  - an den Betreiber-Verteiler (Admin → Benachrichtigungen), je Ereignis abonnierbar
// Kundendaten (Name, Adresse) stehen bewusst in keiner Mail; Betreiber-Mails verlinken nur in den Admin.

/** Ereignisse, die ein Verteiler-Eintrag abonnieren kann. */
export const ADMIN_EVENTS = {
  ORDER_PAID: { label: "Neue bezahlte Bestellung", hint: "Label muss gekauft werden" },
  ORDER_CREATED: { label: "Neue Bestellung angelegt", hint: "noch nicht bezahlt" },
  SUPPORT_MESSAGE: { label: "Support", hint: "neue Anfrage oder Kundennachricht" },
  PAYMENT_PROBLEM: { label: "Zahlungsproblem", hint: "abgelehnt, erstattet, zurückgebucht" },
  ORDER_DELETED: { label: "Bestellung vom Kunden gelöscht", hint: "z. B. bevor das Label gekauft war" },
  SECURITY: { label: "Sicherheit", hint: "Login-Sperren, Änderungen an Zugängen und Konfiguration, CSV-Export, Angriffswellen" },
  ADMIN_LOGIN: { label: "Anmeldung im Admin", hint: "jede erfolgreiche Anmeldung, auch die eigene" },
} as const;
export type AdminEvent = keyof typeof ADMIN_EVENTS;
export const ADMIN_EVENT_KEYS = Object.keys(ADMIN_EVENTS) as AdminEvent[];

const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const shopName = () => process.env.PAYPAL_BRAND_NAME || "Privlabel Germany";

function layout(lines: string[], footer?: string): Pick<Mail, "text" | "html"> {
  // Absätze durch Leerzeilen trennen; Links und Folgezeilen direkt unter ihre Einleitung
  const text = [lines.join("\n\n"), footer ? `—\n${footer}` : ""].filter(Boolean).join("\n\n") + "\n";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linkify = (s: string) => esc(s).replace(/(https?:\/\/[^\s]+)/g, '<a href="$1">$1</a>');
  const html =
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:560px">` +
    lines.map((l) => (l ? `<p style="margin:0 0 12px">${linkify(l)}</p>` : "")).join("") +
    (footer ? `<p style="margin:24px 0 0;font-size:12px;color:#666">${linkify(footer)}</p>` : "") +
    `</div>`;
  return { text, html };
}

async function record(orderId: string | null, type: string, result: { status: string; error?: string }) {
  if (!orderId) return;
  // Nur Art und Ergebnis, keine Adresse: das Protokoll bleibt frei von Kontaktdaten
  await logEvent(orderId, "EMAIL", { type, status: result.status, error: result.error }).catch(() => {});
}

// ---------- an Kunden ----------

function customerFooter(order: Pick<Order, "publicToken">) {
  return `Du bekommst diese E-Mail, weil du bei deiner Bestellung bei ${shopName()} deine Adresse angegeben hast. Bestellung und alle Daten löschen: ${appUrl()}/order/${order.publicToken}#loeschen`;
}

/** Nach bestätigter Zahlung. */
export function mailCustomerPaid(order: Order) {
  if (!order.email) return;
  const product = getProduct(order.productCode);
  const link = `${appUrl()}/order/${order.publicToken}`;
  sendInBackground(async () => {
    const r = await sendMail({
      to: order.email!,
      subject: `Zahlung eingegangen – ${product?.name ?? "deine Bestellung"}`,
      ...layout(
        [
          "Hallo,",
          `danke für deine Zahlung (${formatPrice(order.priceCents)}). Wir erstellen jetzt dein Label für „${product?.name ?? order.productCode}“.`,
          "Sobald es fertig ist, bekommst du noch eine E-Mail. Label und Sendungsnummer findest du dann hier:",
          link,
          "Viele Grüße",
          shopName(),
        ],
        customerFooter(order),
      ),
    });
    await record(order.id, "CUSTOMER_PAID", r);
  });
}

/** Zahlungserinnerung (einmalig, einige Minuten nach der Bestellung). Wartet auf das Ergebnis, damit es protokolliert wird. */
export async function mailCustomerPaymentReminder(order: Order) {
  if (!order.email) return;
  const product = getProduct(order.productCode);
  const link = `${appUrl()}/order/${order.publicToken}`;
  const btc = order.paymentProvider === "btcpay";
  const r = await sendMail({
    to: order.email,
    subject: `Deine Bestellung wartet noch auf die Zahlung – ${product?.name ?? "Bestellung"}`,
    ...layout(
      [
        "Hallo,",
        `deine Bestellung „${product?.name ?? order.productCode}“ (${formatPrice(order.priceCents)}) ist angelegt, die Zahlung ist bei uns aber noch nicht angekommen.`,
        btc
          ? "Hast du schon mit Bitcoin bezahlt? Dann wartet die Zahlung nur noch auf die Bestätigung im Netz, du musst nichts tun. Falls nicht: Die Rechnung ist nur begrenzt gültig. Hier geht es weiter:"
          : "Falls du die Zahlung abgebrochen hast, kannst du sie hier fortsetzen:",
        link,
        "Hast du es dir anders überlegt, ignoriere diese E-Mail einfach. Unbezahlte Bestellungen werden nicht bearbeitet.",
        "Viele Grüße",
        shopName(),
      ],
      customerFooter(order),
    ),
  });
  await record(order.id, "CUSTOMER_PAYMENT_REMINDER", r);
}

/** Label (und ggf. Sendungsnummer) ist hochgeladen. */
export function mailCustomerLabelReady(order: Order) {
  if (!order.email) return;
  const product = getProduct(order.productCode);
  const link = `${appUrl()}/order/${order.publicToken}`;
  const tracking = order.shipmentNo && product?.tracking !== false ? trackingUrl(order.shipmentNo) : null;
  sendInBackground(async () => {
    const r = await sendMail({
      to: order.email!,
      subject: `Dein Label ist fertig – ${product?.name ?? "deine Bestellung"}`,
      ...layout(
        [
          "Hallo,",
          `dein Label für „${product?.name ?? order.productCode}“ ist fertig.`,
          ...(order.shipmentNo ? [`Sendungsnummer: ${order.shipmentNo}`] : []),
          "Label herunterladen und ausdrucken:",
          link,
          ...(tracking ? ["Sendung verfolgen:", tracking] : product?.tracking === false ? ["Hinweis: Dieses Produkt hat keine Sendungsverfolgung."] : []),
          `Spätestens am ${deletionDate(order)?.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" })} löschen wir alle Daten zu dieser Bestellung automatisch, auch das Label. Lade es vorher herunter. Du kannst auch sofort selbst löschen (Link oben).`,
          "Viele Grüße",
          shopName(),
        ],
        customerFooter(order),
      ),
    });
    await record(order.id, "CUSTOMER_LABEL_READY", r);
  });
}

/** Antwort vom Support auf eine Anfrage. Der Text selbst steht nur auf der Seite, nicht in der Mail. */
export function mailCustomerSupportReply(ticket: SupportTicket & { order: Order | null }) {
  if (!ticket.email) return;
  const link = ticket.order ? `${appUrl()}/order/${ticket.order.publicToken}#support` : `${appUrl()}/support/${ticket.publicToken}`;
  sendInBackground(async () => {
    const r = await sendMail({
      to: ticket.email!,
      subject: `Neue Antwort auf deine Anfrage – ${shopName()}`,
      ...layout(["Hallo,", `wir haben auf deine Anfrage „${ticket.subject}“ geantwortet. Du findest die Antwort hier:`, link, "Viele Grüße", shopName()]),
    });
    await record(ticket.orderId, "CUSTOMER_SUPPORT_REPLY", r);
  });
}

// ---------- an den Betreiber-Verteiler ----------

async function recipientsFor(event: AdminEvent): Promise<string[]> {
  const all = await db.notificationRecipient.findMany({ where: { active: true } });
  return all.filter((r) => r.events.split(",").includes(event)).map((r) => r.email);
}

/** Benachrichtigt alle aktiven Verteiler-Einträge, die dieses Ereignis abonniert haben. */
export function notifyAdmins(event: AdminEvent, subject: string, lines: string[], orderId: string | null = null) {
  sendInBackground(async () => {
    const to = await recipientsFor(event);
    if (to.length === 0) return;
    const r = await sendMail({
      to,
      subject: `[${shopName()}] ${subject}`,
      ...layout(lines, `Benachrichtigung „${ADMIN_EVENTS[event].label}“. Abbestellen: ${appUrl()}/admin/benachrichtigungen`),
    });
    await record(orderId, `ADMIN_${event}`, r);
  });
}

const adminOrderLink = (id: string) => `${appUrl()}/admin/orders/${id}`;
const orderSummary = (o: Pick<Order, "productCode" | "priceCents" | "paymentProvider">) =>
  `${getProduct(o.productCode)?.name ?? o.productCode} · ${formatPrice(o.priceCents)} · ${o.paymentProvider}`;

export function notifyOrderPaid(order: Order) {
  const product = getProduct(order.productCode);
  const buy = product ? buyInfo(product) : null;
  notifyAdmins(
    "ORDER_PAID",
    "Neue bezahlte Bestellung",
    [
      "Eine Bestellung ist bezahlt und wartet auf ihr Label:",
      orderSummary(order),
      adminOrderLink(order.id),
      ...(buy ? [`Kaufen bei ${buy.shop} (dort "${buy.pick}" wählen):`, buy.url] : []),
    ],
    order.id,
  );
}

export function notifyOrderCreated(order: Order) {
  notifyAdmins("ORDER_CREATED", "Neue Bestellung (noch unbezahlt)", ["Neue Bestellung angelegt, Zahlung steht noch aus:", orderSummary(order), adminOrderLink(order.id)], order.id);
}

export function notifyPaymentProblem(order: Pick<Order, "id" | "productCode" | "priceCents" | "paymentProvider">, reason: string) {
  notifyAdmins("PAYMENT_PROBLEM", "Zahlungsproblem", [`Bei einer Bestellung gibt es ein Zahlungsproblem: ${reason}`, orderSummary(order), adminOrderLink(order.id)], order.id);
}

export function notifySupportMessage(ticket: Pick<SupportTicket, "id" | "subject">, isNew: boolean) {
  notifyAdmins(
    "SUPPORT_MESSAGE",
    isNew ? `Neue Support-Anfrage: ${ticket.subject}` : `Neue Kundennachricht: ${ticket.subject}`,
    [isNew ? "Es gibt eine neue Support-Anfrage." : "Ein Kunde hat auf eine Anfrage geantwortet.", `${appUrl()}/admin/support/${ticket.id}`],
  );
}

/** Ohne Bestell-ID und Kundendaten: die Bestellung existiert danach nicht mehr. */
export function notifyOrderDeleted(info: { productCode: string; priceCents: number; status: string; hadLabel: boolean }) {
  const name = getProduct(info.productCode)?.name ?? info.productCode;
  const warn = info.status === "PAID" && !info.hadLabel ? " Sie war bezahlt, das Label aber noch nicht hochgeladen: nicht mehr kaufen bzw. aus dem DHL-Warenkorb nehmen." : "";
  notifyAdmins("ORDER_DELETED", "Kunde hat eine Bestellung gelöscht", [`Ein Kunde hat eine Bestellung gelöscht (${name}, ${formatPrice(info.priceCents)}, Status ${info.status}).${warn}`]);
}

/** Testmail aus dem Admin. Wartet auf das Ergebnis, damit der Admin Fehler direkt sieht. */
export async function sendTestMail(to: string) {
  return sendMail({
    to,
    subject: `[${shopName()}] Testmail`,
    ...layout(["Diese Testmail zeigt: Der E-Mail-Versand des Shops funktioniert.", `${appUrl()}/admin/benachrichtigungen`]),
  });
}
