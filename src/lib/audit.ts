import { db } from "./db";
import { notifyAdmins } from "./notify";

// Protokoll der Admin-Aktionen ("Wer hat wann was gemacht"), dauerhaft in der Datenbank (Admin → Verwaltung → Protokoll).
// Ohne IP-Adressen und ohne Geheimnisse: bei Konfigurationswerten steht nur der Name, nie der Wert.
// Sicherheitsrelevante Aktionen gehen zusätzlich als E-Mail an alle, die "Sicherheit" abonniert haben.

export const AUDIT_ACTIONS = {
  LOGIN_OK: { label: "Anmeldung im Admin", alert: "ADMIN_LOGIN" },
  LOGIN_FAILED: { label: "Anmeldung fehlgeschlagen" },
  LOGIN_LOCKED: { label: "Login-Sperre ausgelöst", alert: "SECURITY" },
  LOGOUT: { label: "Abmeldung" },
  PASSWORD_CHANGED: { label: "Eigenes Passwort geändert", alert: "SECURITY" },
  USER_CREATED: { label: "Benutzer angelegt", alert: "SECURITY" },
  USER_DELETED: { label: "Benutzer gelöscht", alert: "SECURITY" },
  USER_ROLE: { label: "Rolle geändert", alert: "SECURITY" },
  USER_PASSWORD_RESET: { label: "Passwort zurückgesetzt", alert: "SECURITY" },
  CONFIG_CHANGED: { label: "Konfiguration geändert", alert: "SECURITY" },
  SETTING_CHANGED: { label: "Einstellung geändert", alert: "SECURITY" },
  RECIPIENTS_CHANGED: { label: "Benachrichtigungen geändert", alert: "SECURITY" },
  CSV_EXPORT: { label: "CSV-Export aller Bestellungen", alert: "SECURITY" },
  ORDER_MARKED_PAID: { label: "Bestellung zu Testzwecken als bezahlt markiert", alert: "SECURITY" },
  ORDER_CANCELLED: { label: "Bestellung storniert" },
  ORDER_RETRY: { label: "Sendung erneut erstellt" },
  LABEL_UPLOADED: { label: "Label/Sendungsnummer hochgeladen" },
  BATCH: { label: "Sammelauftrag" },
  VOUCHER_CREATED: { label: "Guthaben-Code von Hand erstellt", alert: "SECURITY" },
  AUTO_DELETED: { label: "Automatisch gelöscht (Frist abgelaufen)" },
  SECURITY: { label: "Sicherheitshinweis", alert: "SECURITY" },
} as const satisfies Record<string, { label: string; alert?: "SECURITY" | "ADMIN_LOGIN" }>;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

const RETENTION_DAYS = 180;
const g = globalThis as unknown as { __auditCleanup?: number };

/** Eintrag schreiben. Wirft nie: ein Fehler im Protokoll darf keine Admin-Aktion verhindern. */
export async function audit(actor: string | null, action: AuditAction, detail?: string): Promise<void> {
  const clean = detail?.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 300);
  const def: { label: string; alert?: "SECURITY" | "ADMIN_LOGIN" } = AUDIT_ACTIONS[action];
  console.info(`[audit] ${actor ?? "–"}: ${def.label}${clean ? ` · ${clean}` : ""}`);
  try {
    await db.auditLog.create({ data: { actor: actor?.slice(0, 64) ?? null, action, detail: clean ?? null } });
    // Einmal am Tag alte Einträge löschen
    const day = Math.floor(Date.now() / 86_400_000);
    if (g.__auditCleanup !== day) {
      g.__auditCleanup = day;
      await db.auditLog.deleteMany({ where: { at: { lt: new Date(Date.now() - RETENTION_DAYS * 86_400_000) } } });
    }
  } catch (err) {
    console.error("[audit] Schreiben fehlgeschlagen:", err instanceof Error ? err.message : err);
  }
  if (def.alert) {
    notifyAdmins(def.alert, def.alert === "SECURITY" ? `Sicherheit: ${def.label}` : def.label, [
      `${def.label}${actor ? ` (${actor})` : ""}${clean ? `: ${clean}` : ""}`,
      `Zeit: ${new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}`,
      "Warst du das nicht? Sofort das Passwort ändern und unter Benutzer prüfen, wer Zugang hat.",
      `${(process.env.APP_URL ?? "").replace(/\/$/, "")}/admin/protokoll`,
    ]);
  }
}

/** Für Ereignisse, die ein Angreifer beliebig oft auslösen kann: höchstens eine Meldung pro Schlüssel und Stunde. */
const lastAlert = ((globalThis as unknown as { __auditThrottle?: Map<string, number> }).__auditThrottle ??= new Map());
export function auditThrottled(key: string, action: AuditAction, actor: string | null, detail: string) {
  const now = Date.now();
  if ((lastAlert.get(key) ?? 0) > now - 3_600_000) return;
  lastAlert.set(key, now);
  void audit(actor, action, detail);
}

/** Fehlgeschlagene Logins: höchstens 50 Einträge pro Stunde, damit eine Angriffswelle die Datenbank nicht füllt. */
const failed = ((globalThis as unknown as { __auditFailed?: { hour: number; n: number } }).__auditFailed ??= { hour: 0, n: 0 });
export function auditFailedLogin(username: string, detail: string) {
  const hour = Math.floor(Date.now() / 3_600_000);
  if (failed.hour !== hour) Object.assign(failed, { hour, n: 0 });
  if (++failed.n <= 50) void audit(username, "LOGIN_FAILED", detail);
  else if (failed.n === 51) auditThrottled("login-flood", "SECURITY", null, "Mehr als 50 fehlgeschlagene Admin-Logins in dieser Stunde");
}
