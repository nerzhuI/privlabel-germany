import { db, logEvent } from "@/lib/db";
import { notifyPaymentProblem } from "@/lib/notify";
import { verifyStripeSignature } from "@/lib/payments/stripe";
import { settleStripeOrder } from "@/lib/payments/stripeSettle";
import { recordProbe } from "@/lib/traffic";

// Stripe-Webhook. Im Stripe-Dashboard unter Entwickler → Webhooks anlegen:
// URL = <APP_URL>/api/webhooks/stripe, Ereignisse: checkout.session.completed, checkout.session.async_payment_succeeded,
// checkout.session.async_payment_failed, checkout.session.expired, charge.refunded, charge.dispute.created.
// Das Signatur-Geheimnis (whsec_…) kommt in STRIPE_WEBHOOK_SECRET.

type StripeEvent = {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: { object?: { id?: string; object?: string; client_reference_id?: string | null; payment_intent?: string | null; amount_refunded?: number; reason?: string } };
};

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"))) {
    recordProbe("webhook", "Stripe");
    return new Response("Ungültige Signatur", { status: 400 });
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Ungültiges JSON", { status: 400 });
  }
  const obj = event.data?.object;
  if (!obj) return new Response("ok");

  if (event.type?.startsWith("checkout.session.")) {
    // Zuordnung über unsere Bestell-ID; settleStripeOrder prüft alles noch einmal direkt bei Stripe
    const order = obj.client_reference_id ? await db.order.findUnique({ where: { id: obj.client_reference_id } }) : null;
    if (!order || order.paymentProvider !== "stripe" || order.paymentRef !== obj.id) return new Response("ok");
    await logEvent(order.id, "STRIPE_WEBHOOK", { type: event.type, eventId: event.id });
    if (event.type === "checkout.session.async_payment_failed") {
      await logEvent(order.id, "PAYMENT_REJECTED", { provider: "stripe", reason: "Zahlung fehlgeschlagen" });
      notifyPaymentProblem(order, "Stripe: Zahlung fehlgeschlagen");
      return new Response("ok");
    }
    await settleStripeOrder(order);
    return new Response("ok");
  }

  // Erstattung oder Rückbuchung: Bestellung über die PaymentIntent-ID finden (paymentRef nach Zahlung)
  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    const pi = obj.payment_intent;
    const order = pi ? await db.order.findFirst({ where: { paymentProvider: "stripe", paymentRef: pi } }) : null;
    if (!order) return new Response("ok");
    if (event.type === "charge.refunded") {
      await logEvent(order.id, "PAYMENT_REFUNDED", { provider: "stripe", amountRefunded: obj.amount_refunded });
    } else {
      await logEvent(order.id, "PAYMENT_DISPUTED", { provider: "stripe", reason: obj.reason });
      notifyPaymentProblem(order, `Stripe: Rückbuchung (Dispute) eröffnet${obj.reason ? `, Grund: ${obj.reason}` : ""}. Im Stripe-Dashboard reagieren.`);
    }
  }
  return new Response("ok");
}
