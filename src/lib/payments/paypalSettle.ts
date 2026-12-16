import type { Order } from "@prisma/client";
import { logEvent } from "../db";
import { markPaidAndFulfill } from "../fulfillment";
import { notifyPaymentProblem } from "../notify";
import { capturePayPalOrder, checkPayPalOrder, getPayPalOrder } from "./paypal";

/**
 * PayPal-Zahlung einer Bestellung abschließen. Wird vom Rücksprung UND vom Webhook aufgerufen,
 * deshalb idempotent: Abbuchung mit fester Request-ID, markPaidAndFulfill wechselt nur einmal auf PAID.
 * Verlässt sich nie auf Daten aus Rücksprung/Webhook, sondern fragt PayPal selbst.
 */
export async function settlePayPalOrder(order: Order): Promise<void> {
  if (order.status !== "PENDING_PAYMENT" || !order.paymentRef) return;

  let pp = await getPayPalOrder(order.paymentRef);
  if (pp.status === "APPROVED") pp = await capturePayPalOrder(pp.id, order.id);

  const result = checkPayPalOrder(pp, order);
  if (!result.ok) {
    await logEvent(order.id, result.pending ? "PAYMENT_PENDING" : "PAYMENT_REJECTED", { provider: "paypal", reason: result.problem });
    if (!result.pending) notifyPaymentProblem(order, `PayPal: ${result.problem}`);
    return;
  }
  await logEvent(order.id, "PAYPAL_CAPTURED", { paypalOrderId: pp.id, captureId: result.captureId });
  await markPaidAndFulfill(order.id, pp.id);
}
