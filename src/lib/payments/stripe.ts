import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order } from "@prisma/client";
import { itemName } from "../products";
import type { PaymentProvider } from "./index";

// Stripe Checkout (gehostete Zahlseite bei Stripe, kein Stripe-JavaScript im Shop).
// Doku: https://docs.stripe.com/api/checkout/sessions
//
// Ablauf: Checkout-Session anlegen → Kunde zahlt auf checkout.stripe.com (Karte, Apple Pay, Google Pay …, je nach
// Einstellung im Stripe-Dashboard) → Rücksprung auf /api/payments/stripe/return → wir fragen die Session bei Stripe ab
// und prüfen Betrag/Bestell-ID → erst dann Label. Schließt der Kunde vorher den Browser, erledigt das der Webhook.
// An Stripe gehen Bestell-ID, Produktname und Betrag; keine Adresse. Die E-Mail fragt Stripe selbst ab (Pflicht bei Checkout),
// wir speichern sie nicht.

export type StripeSession = {
  id: string;
  object: "checkout.session";
  url: string | null;
  status: "open" | "complete" | "expired" | null;
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
  metadata?: Record<string, string>;
  payment_intent: string | { id: string } | null;
  livemode: boolean;
};

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}

/** API-Adresse; STRIPE_API_BASE nur für Tests. */
function stripeBase() {
  return (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
}

/** Verschachtelte Parameter im Stripe-Format: a[b][c]=… */
function formEncode(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? formEncode(item, `${key}[${i}]`, out) : out.append(`${key}[${i}]`, String(item))));
    else if (typeof v === "object") formEncode(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function api<T>(path: string, init: { method?: "GET" | "POST"; body?: Record<string, unknown>; idempotencyKey?: string } = {}): Promise<T> {
  const res = await fetch(`${stripeBase()}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      // Gleicher Schlüssel = Stripe legt die Session nur einmal an
      ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
    },
    body: init.body ? formEncode(init.body).toString() : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; type?: string } };
  // Nur die Fehlermeldung loggen, nie die Anfrage (enthält ggf. E-Mail)
  if (!res.ok) throw new Error(`Stripe-Fehler ${path.split("?")[0]} (HTTP ${res.status}): ${data.error?.type ?? ""} ${data.error?.message ?? ""}`.trim());
  return data as T;
}

const enabled = () => !!process.env.STRIPE_SECRET_KEY;

export const stripeProvider: PaymentProvider = {
  id: "stripe",
  label: "Karte, Apple Pay, Google Pay",
  hint: "Abgewickelt über Stripe; Stripe fragt dort nach einer E-Mail-Adresse",
  enabled,
  async start(order: Order) {
    const appUrl = env("APP_URL").replace(/\/$/, "");
    const session = await api<StripeSession>("/v1/checkout/sessions", {
      method: "POST",
      idempotencyKey: `create-${order.id}`,
      body: {
        mode: "payment",
        locale: "de",
        submit_type: "pay",
        client_reference_id: order.id,
        metadata: { order_id: order.id },
        payment_intent_data: { metadata: { order_id: order.id }, description: order.productCode.startsWith("GUTHABEN-") ? "Guthaben" : "Versandlabel" },
        // Eingegebene E-Mail vorbelegen, damit der Kunde sie nicht doppelt tippt
        customer_email: order.email ?? undefined,
        line_items: [
          {
            quantity: 1,
            price_data: { currency: "eur", unit_amount: order.priceCents, product_data: { name: itemName(order.productCode) } },
          },
        ],
        // Stripe ersetzt {CHECKOUT_SESSION_ID}; wir verlassen uns trotzdem nur auf die eigene Abfrage
        success_url: `${appUrl}/api/payments/stripe/return?o=${encodeURIComponent(order.publicToken)}&s={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/order/${order.publicToken}`,
      },
    });
    if (!session.url) throw new Error("Stripe hat keinen Zahlungslink geliefert");
    return { ref: session.id, redirectUrl: session.url, paymentUrl: session.url };
  },
};

export function getStripeSession(id: string) {
  return api<StripeSession>(`/v1/checkout/sessions/${encodeURIComponent(id)}`);
}

/** Prüft eine Checkout-Session gegen unsere Bestellung. pending = noch nicht bezahlt, aber nicht gescheitert. */
export function checkStripeSession(
  s: StripeSession,
  order: Pick<Order, "id" | "priceCents">,
): { ok: true; paymentIntent: string } | { ok: false; pending: boolean; expired?: boolean; problem: string } {
  if ((s.client_reference_id ?? s.metadata?.order_id) !== order.id) return { ok: false, pending: false, problem: "Bestell-ID bei Stripe passt nicht" };
  if (s.status === "expired") return { ok: false, pending: false, expired: true, problem: "Zahlseite abgelaufen" };
  if (s.payment_status !== "paid") return { ok: false, pending: true, problem: `Noch nicht bezahlt (Status ${s.status}/${s.payment_status})` };
  if (s.currency !== "eur") return { ok: false, pending: false, problem: `Falsche Währung ${s.currency}` };
  if (s.amount_total !== order.priceCents) return { ok: false, pending: false, problem: `Betrag ${s.amount_total} Cent passt nicht` };
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
  return { ok: true, paymentIntent: pi ?? s.id };
}

/**
 * Webhook-Signatur prüfen (Header Stripe-Signature: t=<Zeit>,v1=<HMAC-SHA256 über "t.body">).
 * Höchstens 5 Minuten alt, sonst könnte ein mitgeschnittenes Ereignis wiederholt werden.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, now = Date.now()): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return sigs.some((sig) => {
    const got = Buffer.from(sig, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
