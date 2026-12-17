import { db, logEvent } from "@/lib/db";
import { settleStripeOrder } from "@/lib/payments/stripeSettle";

// Rücksprung von Stripe nach der Zahlung: ?o=<Bestell-Token>&s=<Checkout-Session-ID>
export async function GET(req: Request) {
  const url = new URL(req.url);
  const publicToken = url.searchParams.get("o") ?? "";
  const sessionId = url.searchParams.get("s") ?? "";
  const appUrl = (process.env.APP_URL ?? url.origin).replace(/\/$/, "");

  const order = await db.order.findUnique({ where: { publicToken } });
  if (!order) return Response.redirect(`${appUrl}/`, 303);

  if (order.paymentProvider === "stripe" && sessionId === order.paymentRef) {
    try {
      await settleStripeOrder(order);
    } catch (err) {
      // Nicht schlimm: Der Webhook versucht es erneut, der Kunde sieht "Warte auf Zahlung"
      await logEvent(order.id, "PAYMENT_SETTLE_FAILED", { provider: "stripe", message: err instanceof Error ? err.message : String(err) });
    }
  }
  return Response.redirect(`${appUrl}/order/${order.publicToken}`, 303);
}
