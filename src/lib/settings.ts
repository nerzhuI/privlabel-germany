import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { PRODUCTS, type Product } from "./products";

// Einstellungen, die im Admin geändert werden (Tabelle Setting):
//  - Wartungsmodus mit Hinweistext
//  - abgeschaltete Zahlarten und Produkte
//  - Überschreibungen einzelner .env-Werte ("env.NAME"), nur für Benutzer mit Admin-Rolle
//
// .env-Überschreibungen werden in process.env eingesetzt, damit der restliche Code unverändert process.env liest.
// Wird eine Überschreibung entfernt, gilt wieder der Wert aus der Server-.env.
// Die Werte liegen mit AES-256-GCM verschlüsselt in der Datenbank (Schlüssel aus ADMIN_SESSION_SECRET), damit ein
// Datenbank-Backup allein keine Zugangsdaten verrät.

export type EnvFieldType = "text" | "secret" | "url" | "int" | "bool" | "email" | "links";
export type EnvField = { key: string; label: string; group: string; type: EnvFieldType; hint?: string };

/**
 * Nur diese Werte sind im Admin änderbar. Bewusst NICHT: DATABASE_URL, ADMIN_SESSION_SECRET, APP_URL, NODE_ENV,
 * ENABLE_TEST_PAYMENT – davon hängen Start, Anmeldung und Sicherheit ab.
 */
export const ENV_FIELDS: EnvField[] = [
  { group: "PayPal", key: "PAYPAL_CLIENT_ID", label: "Client-ID", type: "text" },
  { group: "PayPal", key: "PAYPAL_CLIENT_SECRET", label: "Secret", type: "secret" },
  { group: "PayPal", key: "PAYPAL_WEBHOOK_ID", label: "Webhook-ID", type: "text", hint: "Ohne Webhook-ID werden Webhooks abgelehnt" },
  { group: "PayPal", key: "PAYPAL_SANDBOX", label: "Sandbox", type: "bool", hint: "false = Live-Konto; leer = Sandbox" },
  { group: "PayPal", key: "PAYPAL_BRAND_NAME", label: "Name auf der PayPal-Seite", type: "text" },
  { group: "Stripe", key: "STRIPE_SECRET_KEY", label: "Geheimschlüssel", type: "secret", hint: "Eingeschränkter Schlüssel rk_live_… (oder sk_live_…); rk_test_… für Tests" },
  { group: "Stripe", key: "STRIPE_WEBHOOK_SECRET", label: "Webhook-Signaturgeheimnis", type: "secret", hint: "whsec_… vom Webhook-Endpunkt; ohne werden Webhooks abgelehnt" },
  { group: "BTCPay", key: "BTCPAY_URL", label: "Server-Adresse", type: "url" },
  { group: "BTCPay", key: "BTCPAY_STORE_ID", label: "Store-ID", type: "text" },
  { group: "BTCPay", key: "BTCPAY_API_KEY", label: "API-Key", type: "secret" },
  { group: "BTCPay", key: "BTCPAY_WEBHOOK_SECRET", label: "Webhook-Secret", type: "secret" },
  { group: "BTCPay", key: "BTCPAY_SPEED_POLICY", label: "Bestätigungen", type: "text", hint: "HighSpeed, MediumSpeed, LowMediumSpeed oder LowSpeed; leer = MediumSpeed" },
  { group: "BTCPay", key: "BTCPAY_EXPIRATION_MINUTES", label: "Rechnung gültig (Minuten)", type: "int", hint: "leer = 30" },
  { group: "E-Mail", key: "SMTP_HOST", label: "SMTP-Server", type: "text" },
  { group: "E-Mail", key: "SMTP_PORT", label: "SMTP-Port", type: "int", hint: "587 (STARTTLS) oder 465 (TLS); leer = 587" },
  { group: "E-Mail", key: "SMTP_USER", label: "SMTP-Benutzer", type: "text" },
  { group: "E-Mail", key: "SMTP_PASSWORD", label: "SMTP-Passwort", type: "secret" },
  { group: "E-Mail", key: "MAIL_FROM", label: "Absender", type: "text", hint: "z. B. Privlabel Germany <shop@privlabel.de>" },
  { group: "E-Mail", key: "MAIL_REPLY_TO", label: "Antwort an", type: "email" },
  { group: "E-Mail", key: "PAYMENT_REMINDER_MINUTES", label: "Zahlungserinnerung nach (Minuten)", type: "int", hint: "0 = aus; leer = 10" },
  {
    group: "Admin",
    key: "ADMIN_QUICK_LINKS",
    label: "Links in der Admin-Leiste",
    type: "links",
    hint: "Name | https://… , mehrere durch ; getrennt",
  },
];

const ENV_KEYS = new Set(ENV_FIELDS.map((f) => f.key));
export const isEditableEnvKey = (key: string) => ENV_KEYS.has(key);

// ---------- Verschlüsselung ----------

function cryptoKey(): Buffer {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET fehlt oder ist zu kurz");
  return createHash("sha256").update(`privlabel-settings:${secret}`).digest();
}

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cryptoKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url")}`;
}

function decrypt(stored: string): string | null {
  try {
    if (!stored.startsWith("v1:")) return null;
    const raw = Buffer.from(stored.slice(3), "base64url");
    const decipher = createDecipheriv("aes-256-gcm", cryptoKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null; // z. B. ADMIN_SESSION_SECRET geändert: Überschreibung wird ignoriert
  }
}

// ---------- Laden und Zwischenspeichern ----------

export type ShopSettings = {
  maintenance: boolean;
  maintenanceMessage: string;
  disabledPayments: string[];
  disabledProducts: string[];
  /** .env-Schlüssel, die gerade aus dem Admin überschrieben sind */
  envOverrides: string[];
  /** Überschreibungen, die sich nicht entschlüsseln ließen */
  envBroken: string[];
};

type Store = {
  loadedAt: number;
  settings: ShopSettings | null;
  loading: Promise<ShopSettings> | null;
  /** Werte der Server-.env vor allen Überschreibungen */
  envOriginal: Record<string, string | undefined> | null;
};
const g = globalThis as unknown as { __shopSettings?: Store };
const store: Store = (g.__shopSettings ??= { loadedAt: 0, settings: null, loading: null, envOriginal: null });

const TTL_MS = 5_000;
const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

async function load(): Promise<ShopSettings> {
  const rows = new Map((await db.setting.findMany()).map((r) => [r.key, r.value]));

  // .env-Überschreibungen anwenden bzw. wieder auf den Server-Wert zurücksetzen
  store.envOriginal ??= Object.fromEntries([...ENV_KEYS].map((k) => [k, process.env[k]]));
  const envOverrides: string[] = [];
  const envBroken: string[] = [];
  for (const key of ENV_KEYS) {
    const stored = rows.get(`env.${key}`);
    const value = stored === undefined ? null : decrypt(stored);
    if (stored !== undefined && value === null) envBroken.push(key);
    if (value !== null) {
      process.env[key] = value;
      envOverrides.push(key);
    } else if (store.envOriginal[key] === undefined) delete process.env[key];
    else process.env[key] = store.envOriginal[key];
  }

  return {
    maintenance: rows.get("maintenance") === "on",
    maintenanceMessage: rows.get("maintenance.message") ?? "",
    disabledPayments: list(rows.get("payments.disabled")),
    disabledProducts: list(rows.get("products.disabled")),
    envOverrides,
    envBroken,
  };
}

/** Aktuelle Einstellungen (höchstens wenige Sekunden alt). Setzt dabei die .env-Überschreibungen. */
export async function getShopSettings(): Promise<ShopSettings> {
  if (store.settings && Date.now() - store.loadedAt < TTL_MS) return store.settings;
  store.loading ??= load()
    .then((s) => {
      store.settings = s;
      store.loadedAt = Date.now();
      return s;
    })
    .finally(() => (store.loading = null));
  return store.loading;
}

async function reload() {
  store.loadedAt = 0;
  return getShopSettings();
}

/** Server-Wert aus der .env (ohne Admin-Überschreibung). */
export function originalEnv(key: string): string | undefined {
  return store.envOriginal ? store.envOriginal[key] : process.env[key];
}

// ---------- Schreiben ----------

async function put(key: string, value: string | null, by: string) {
  if (value === null) await db.setting.deleteMany({ where: { key } });
  else await db.setting.upsert({ where: { key }, create: { key, value, updatedBy: by }, update: { value, updatedBy: by } });
}

export async function setMaintenance(on: boolean, message: string, by: string) {
  await put("maintenance", on ? "on" : null, by);
  await put("maintenance.message", message.trim() ? message.trim().slice(0, 500) : null, by);
  await reload();
}

export async function setDisabled(kind: "payments" | "products", ids: string[], by: string) {
  await put(`${kind}.disabled`, ids.length ? [...new Set(ids)].join(",") : null, by);
  await reload();
}

/** value === null entfernt die Überschreibung (dann gilt wieder die Server-.env). */
export async function setEnvOverride(key: string, value: string | null, by: string) {
  if (!isEditableEnvKey(key)) throw new Error(`${key} ist nicht änderbar`);
  await put(`env.${key}`, value === null ? null : encrypt(value), by);
  await reload();
}

/** Wann und von wem ein Wert zuletzt geändert wurde (für die Anzeige). */
export async function settingMeta(): Promise<Record<string, { updatedBy: string | null; updatedAt: Date }>> {
  const rows = await db.setting.findMany({ select: { key: true, updatedBy: true, updatedAt: true } });
  return Object.fromEntries(rows.map((r) => [r.key, { updatedBy: r.updatedBy, updatedAt: r.updatedAt }]));
}

// ---------- Prüfen von Eingaben ----------

/** Gibt eine Fehlermeldung oder null zurück. */
export function envValueProblem(field: EnvField, value: string): string | null {
  if (value.length > 2000) return "Zu lang";
  if (/[\r\n\0]/.test(value)) return "Keine Zeilenumbrüche";
  if (field.key === "STRIPE_SECRET_KEY" && !/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(value))
    return "Erwartet einen Stripe-Geheimschlüssel (rk_live_… oder sk_live_…), nicht den veröffentlichbaren pk_…";
  if (field.key === "STRIPE_WEBHOOK_SECRET" && !/^whsec_[A-Za-z0-9]{10,}$/.test(value)) return "Erwartet whsec_…";
  switch (field.type) {
    case "int":
      return /^\d{1,6}$/.test(value) ? null : "Bitte eine ganze Zahl";
    case "bool":
      return value === "true" || value === "false" ? null : "Nur true oder false";
    case "email":
      return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value) ? null : "Bitte eine gültige E-Mail-Adresse";
    case "url":
      return safeUrl(value) ? null : "Bitte eine https-Adresse";
    case "links":
      return parseQuickLinks(value).invalid.length ? `Ungültig: ${parseQuickLinks(value).invalid.join(", ")}` : null;
    default:
      return null;
  }
}

function safeUrl(value: string): URL | null {
  try {
    const u = new URL(value);
    if (u.protocol === "https:") return u;
    if (u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname)) return u;
  } catch {}
  return null;
}

export type QuickLink = { label: string; url: string };

/** "Name | https://… ; Name2 | https://…" – Name optional (dann der Hostname). Nur https-Links. */
export function parseQuickLinks(raw: string | undefined): { links: QuickLink[]; invalid: string[] } {
  const links: QuickLink[] = [];
  const invalid: string[] = [];
  for (const part of (raw ?? "").split(";").map((s) => s.trim()).filter(Boolean)) {
    const i = part.indexOf("|");
    const label = i >= 0 ? part.slice(0, i).trim() : "";
    const url = safeUrl((i >= 0 ? part.slice(i + 1) : part).trim());
    if (!url) invalid.push(label || part.slice(0, 40));
    else links.push({ label: label || url.hostname, url: url.toString() });
  }
  return { links, invalid };
}

export async function quickLinks(): Promise<QuickLink[]> {
  await getShopSettings();
  return parseQuickLinks(process.env.ADMIN_QUICK_LINKS).links;
}

// ---------- Produkte ----------

/** Produkte, die Kunden gerade bestellen können (im Admin nicht abgeschaltet). */
export async function availableProducts(): Promise<Product[]> {
  const { disabledProducts } = await getShopSettings();
  return PRODUCTS.filter((p) => !disabledProducts.includes(p.code));
}
