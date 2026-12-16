import { db, logEvent } from "@/lib/db";
import { PAYPAL_PROVIDER_IDS } from "@/lib/payments/paypal";
import { settlePayPalOrder } from "@/lib/payments/paypalSettle";

// Rücksprung von PayPal nach der Freigabe: ?o=<Bestell-Token>&token=<PayPal-Order-ID>&PayerID=…
export async function GET(req: Request) {
  const url = new URL(req.url);
  const publicToken = url.searchParams.get("o") ?? "";
  const ppOrderId = url.searchParams.get("token") ?? "";
  const appUrl = (process.env.APP_URL ?? url.origin).replace(/\/$/, "");

  const order = await db.order.findUnique({ where: { publicToken } });
  if (!order) return Response.redirect(`${appUrl}/`, 303);

  if (PAYPAL_PROVIDER_IDS.includes(order.paymentProvider) && ppOrderId === order.paymentRef) {
    try {
      await settlePayPalOrder(order);
    } catch (err) {
      // Nicht schlimm: Der Webhook versucht es erneut, der Kunde sieht "Warte auf Zahlung"
      await logEvent(order.id, "PAYMENT_SETTLE_FAILED", { provider: "paypal", message: err instanceof Error ? err.message : String(err) });
    }
  }
  return Response.redirect(`${appUrl}/order/${order.publicToken}`, 303);
}
