import { db, logEvent } from "@/lib/db";
import { PAYPAL_PROVIDER_IDS, verifyPayPalWebhook } from "@/lib/payments/paypal";
import { notifyPaymentProblem } from "@/lib/notify";
import { settlePayPalOrder } from "@/lib/payments/paypalSettle";
import { recordProbe } from "@/lib/traffic";

// PayPal-Webhook. Im PayPal-Entwicklerportal unter der App anlegen:
// URL = <APP_URL>/api/webhooks/paypal, Ereignisse: CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED,
// PAYMENT.CAPTURE.DENIED, PAYMENT.CAPTURE.REFUNDED, PAYMENT.CAPTURE.REVERSED. Die Webhook-ID kommt in PAYPAL_WEBHOOK_ID.

type WebhookEvent = {
  id?: string;
  event_type?: string;
  resource?: { id?: string; supplementary_data?: { related_ids?: { order_id?: string } } };
};

export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifyPayPalWebhook(req.headers, raw))) {
    recordProbe("webhook", "PayPal");
    return new Response("Ungültige Signatur", { status: 401 });
  }

  const event = JSON.parse(raw) as WebhookEvent;
  // Bei Bestell-Ereignissen ist resource.id die PayPal-Order, bei Abbuchungen steht sie in related_ids
  const ppOrderId = event.event_type?.startsWith("CHECKOUT.ORDER.") ? event.resource?.id : event.resource?.supplementary_data?.related_ids?.order_id;
  if (!ppOrderId) return new Response("ok");

  const order = await db.order.findFirst({ where: { paymentProvider: { in: PAYPAL_PROVIDER_IDS }, paymentRef: ppOrderId } });
  if (!order) return new Response("ok"); // gehört nicht zu uns oder vom Kunden gelöscht, trotzdem 200

  await logEvent(order.id, "PAYPAL_WEBHOOK", { type: event.event_type, eventId: event.id });

  switch (event.event_type) {
    case "CHECKOUT.ORDER.APPROVED":
    case "PAYMENT.CAPTURE.COMPLETED":
      await settlePayPalOrder(order);
      break;
    case "PAYMENT.CAPTURE.DENIED":
    case "PAYMENT.CAPTURE.REFUNDED":
    case "PAYMENT.CAPTURE.REVERSED":
      // Geld ist (wieder) weg. Nichts automatisch ändern, aber im Admin deutlich machen.
      await logEvent(order.id, "PAYMENT_REVERSED", { provider: "paypal", type: event.event_type });
      notifyPaymentProblem(order, `PayPal meldet ${event.event_type}`);
      await db.order.update({ where: { id: order.id }, data: { errorMessage: `PayPal: ${event.event_type}. Bitte prüfen.` } });
      break;
  }
  return new Response("ok");
}
