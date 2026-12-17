import type { Order } from "@prisma/client";
import { db, logEvent } from "../db";
import { markPaidAndFulfill } from "../fulfillment";
import { notifyPaymentProblem } from "../notify";
import { checkStripeSession, getStripeSession } from "./stripe";

/**
 * Stripe-Zahlung einer Bestellung abschließen. Vom Rücksprung UND vom Webhook aufgerufen, deshalb idempotent
 * (markPaidAndFulfill wechselt nur einmal auf PAID). Fragt Stripe immer selbst, statt Rücksprung/Webhook zu glauben.
 */
export async function settleStripeOrder(order: Order): Promise<void> {
  if (order.status !== "PENDING_PAYMENT" || !order.paymentRef) return;
  const s = await getStripeSession(order.paymentRef);
  const result = checkStripeSession(s, order);
  if (!result.ok) {
    if (result.expired) {
      await db.order.updateMany({ where: { id: order.id, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", errorMessage: "Stripe: Zahlseite abgelaufen" } });
      await logEvent(order.id, "PAYMENT_EXPIRED", { provider: "stripe" });
      return;
    }
    await logEvent(order.id, result.pending ? "PAYMENT_PENDING" : "PAYMENT_REJECTED", { provider: "stripe", reason: result.problem });
    if (!result.pending) notifyPaymentProblem(order, `Stripe: ${result.problem}`);
    return;
  }
  await logEvent(order.id, "STRIPE_PAID", { session: s.id, paymentIntent: result.paymentIntent, livemode: s.livemode });
  // paymentRef wird zur PaymentIntent-ID, damit spätere Erstattungen/Rückbuchungen zugeordnet werden können
  await markPaidAndFulfill(order.id, result.paymentIntent);
}
