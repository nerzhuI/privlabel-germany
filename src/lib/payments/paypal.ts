import type { Order } from "@prisma/client";
import type { PaymentProvider } from "./index";

// PayPal Checkout über die Orders API v2 (Weiterleitung, kein JavaScript-SDK im Shop).
// Doku: https://developer.paypal.com/docs/api/orders/v2/
//
// Ablauf: PayPal-Order anlegen → Kunde bestätigt auf der PayPal-Seite (Login oder Karte als Gast)
// → Rücksprung auf /api/payments/paypal/return → wir buchen ab ("capture") und prüfen Betrag/Bestell-ID
// → erst dann Label. Schließt der Kunde vorher den Browser, erledigt das der Webhook.
// An PayPal gehen nur Bestell-ID und Betrag, keine Adresse (shipping_preference NO_SHIPPING).

type Link = { href: string; rel: string };
type Money = { currency_code: string; value: string };
type Capture = { id: string; status: string; amount: Money; custom_id?: string };

export type PayPalOrder = {
  id: string;
  status: "CREATED" | "SAVED" | "APPROVED" | "VOIDED" | "COMPLETED" | "PAYER_ACTION_REQUIRED";
  links?: Link[];
  purchase_units?: {
    reference_id?: string;
    custom_id?: string;
    amount?: Money;
    payments?: { captures?: Capture[] };
  }[];
};

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}

/** API-Adresse: Sandbox, solange PAYPAL_SANDBOX nicht ausdrücklich "false" ist. PAYPAL_API_BASE nur für Tests. */
export function paypalBase(): string {
  if (process.env.PAYPAL_API_BASE) return process.env.PAYPAL_API_BASE.replace(/\/$/, "");
  return process.env.PAYPAL_SANDBOX === "false" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

// Gilt nur für genau diese Zugangsdaten: werden sie im Admin geändert, wird neu angemeldet
let cachedToken: { value: string; expires: number; for: string } | null = null;

async function accessToken(): Promise<string> {
  const tokenFor = `${paypalBase()}|${process.env.PAYPAL_CLIENT_ID}|${process.env.PAYPAL_CLIENT_SECRET}`;
  if (cachedToken && cachedToken.for === tokenFor && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const auth = Buffer.from(`${env("PAYPAL_CLIENT_ID")}:${env("PAYPAL_CLIENT_SECRET")}`).toString("base64");
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !data.access_token) throw new Error(`PayPal-Anmeldung fehlgeschlagen (HTTP ${res.status})`);
  cachedToken = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 300) * 1000, for: tokenFor };
  return data.access_token;
}

async function api<T>(path: string, init: RequestInit & { requestId?: string } = {}): Promise<T> {
  const { requestId, ...rest } = init;
  const res = await fetch(`${paypalBase()}${path}`, {
    ...rest,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      // Gleiche Request-ID = PayPal führt die Aktion nur einmal aus (Schutz gegen doppeltes Abbuchen)
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      Prefer: "return=representation",
    },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`PayPal-Fehler ${path} (HTTP ${res.status}): ${JSON.stringify(data)}`);
  return data as T;
}

const enabled = () => !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

function makeProvider(id: string, label: string, hint: string, landingPage: "LOGIN" | "GUEST_CHECKOUT"): PaymentProvider {
  return {
    id,
    label,
    hint,
    enabled: () => enabled() && (id !== "paypal_card" || process.env.PAYPAL_CARD_ENABLED !== "false"),
    async start(order: Order) {
      const appUrl = env("APP_URL").replace(/\/$/, "");
      const pp = await api<PayPalOrder>("/v2/checkout/orders", {
        method: "POST",
        requestId: `create-${order.id}`,
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [
            {
              reference_id: order.id,
              custom_id: order.id,
              description: order.productCode.startsWith("GUTHABEN-") ? "Guthaben" : "Versandlabel",
              amount: { currency_code: "EUR", value: (order.priceCents / 100).toFixed(2) },
            },
          ],
          payment_source: {
            paypal: {
              experience_context: {
                brand_name: process.env.PAYPAL_BRAND_NAME || undefined,
                locale: "de-DE",
                landing_page: landingPage,
                shipping_preference: "NO_SHIPPING",
                user_action: "PAY_NOW",
                // PayPal hängt ?token=<PayPal-Order-ID> an, deshalb heißt unser Parameter "o"
                return_url: `${appUrl}/api/payments/paypal/return?o=${encodeURIComponent(order.publicToken)}`,
                cancel_url: `${appUrl}/order/${order.publicToken}`,
              },
            },
          },
        }),
      });
      const approve = pp.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
      if (!approve) throw new Error("PayPal hat keinen Zahlungslink geliefert");
      return { ref: pp.id, redirectUrl: approve, paymentUrl: approve };
    },
  };
}

export const paypalProvider = makeProvider("paypal", "PayPal", "Mit deinem PayPal-Konto bezahlen", "LOGIN");
export const paypalCardProvider = makeProvider(
  "paypal_card",
  "Kredit- oder Debitkarte",
  "Visa, Mastercard u. a., abgewickelt über PayPal, ohne PayPal-Konto",
  "GUEST_CHECKOUT",
);
export const PAYPAL_PROVIDER_IDS = [paypalProvider.id, paypalCardProvider.id];

export function getPayPalOrder(id: string) {
  return api<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(id)}`);
}

export function capturePayPalOrder(id: string, orderId: string) {
  return api<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(id)}/capture`, { method: "POST", requestId: `capture-${orderId}`, body: "{}" });
}

/**
 * Prüft eine abgeschlossene PayPal-Order gegen unsere Bestellung.
 * pending = Zahlung noch nicht endgültig (z. B. Prüfung bei PayPal), später kommt der Webhook.
 */
export function checkPayPalOrder(
  pp: PayPalOrder,
  order: Pick<Order, "id" | "paymentRef" | "priceCents">,
): { ok: true; captureId: string } | { ok: false; pending: boolean; problem: string } {
  if (pp.id !== order.paymentRef) return { ok: false, pending: false, problem: "PayPal-Order-ID passt nicht zur Bestellung" };
  const pu = pp.purchase_units?.[0];
  if (!pu || (pu.custom_id ?? pu.reference_id) !== order.id) return { ok: false, pending: false, problem: "Bestell-ID bei PayPal passt nicht" };
  const capture = pu.payments?.captures?.[0];
  if (!capture) return { ok: false, pending: pp.status !== "VOIDED", problem: `Noch nicht abgebucht (Status ${pp.status})` };
  if (capture.status === "PENDING") return { ok: false, pending: true, problem: "Zahlung bei PayPal noch in Prüfung" };
  if (capture.status !== "COMPLETED") return { ok: false, pending: false, problem: `Abbuchung hat Status ${capture.status}` };
  if (capture.amount.currency_code !== "EUR") return { ok: false, pending: false, problem: `Falsche Währung ${capture.amount.currency_code}` };
  if (Math.round(Number(capture.amount.value) * 100) !== order.priceCents) {
    return { ok: false, pending: false, problem: `Betrag ${capture.amount.value} passt nicht` };
  }
  return { ok: true, captureId: capture.id };
}

/**
 * Webhook-Signatur von PayPal prüfen lassen (POST /v1/notifications/verify-webhook-signature).
 * Das Ereignis geht unverändert (roh) mit, damit die Prüfsumme stimmt.
 */
export async function verifyPayPalWebhook(headers: Headers, rawBody: string): Promise<boolean> {
  const h = (k: string) => headers.get(k) ?? "";
  if (!h("paypal-transmission-sig") || !process.env.PAYPAL_WEBHOOK_ID) return false;
  // Nur ein vollständiges JSON-Objekt einsetzen, sonst ließen sich eigene Felder (z. B. webhook_id) einschmuggeln
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
  } catch {
    return false;
  }
  const body =
    `{"auth_algo":${JSON.stringify(h("paypal-auth-algo"))},"cert_url":${JSON.stringify(h("paypal-cert-url"))},` +
    `"transmission_id":${JSON.stringify(h("paypal-transmission-id"))},"transmission_sig":${JSON.stringify(h("paypal-transmission-sig"))},` +
    `"transmission_time":${JSON.stringify(h("paypal-transmission-time"))},"webhook_id":${JSON.stringify(process.env.PAYPAL_WEBHOOK_ID)},` +
    `"webhook_event":${rawBody}}`;
  try {
    const res = await api<{ verification_status?: string }>("/v1/notifications/verify-webhook-signature", { method: "POST", body });
    return res.verification_status === "SUCCESS";
  } catch {
    return false;
  }
}
