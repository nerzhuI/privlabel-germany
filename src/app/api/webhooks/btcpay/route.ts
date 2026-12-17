import { db, logEvent } from "@/lib/db";
import { markPaidAndFulfill } from "@/lib/fulfillment";
import { notifyPaymentProblem } from "@/lib/notify";
import { fetchInvoice, invoiceMatchesOrder, verifyBtcpaySignature } from "@/lib/payments/btcpay";
import { recordProbe } from "@/lib/traffic";

// BTCPay meldet hier Statuswechsel einer Rechnung.
// In BTCPay unter Store → Webhooks anlegen: URL = <APP_URL>/api/webhooks/btcpay, Secret = BTCPAY_WEBHOOK_SECRET.

type WebhookEvent = { type?: string; invoiceId?: string; deliveryId?: string; isRedelivery?: boolean };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyBtcpaySignature(raw, req.headers.get("btcpay-sig"))) {
    recordProbe("webhook", "BTCPay");
    return new Response("Ungültige Signatur", { status: 401 });
  }

  let event: WebhookEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Ungültiges JSON", { status: 400 });
  }
  if (!event.invoiceId) return new Response("ok"); // z. B. Test-Ping ohne Rechnung

  const order = await db.order.findFirst({ where: { paymentProvider: "btcpay", paymentRef: event.invoiceId } });
  if (!order) return new Response("ok"); // Rechnung gehört nicht zu uns, trotzdem 200, sonst wiederholt BTCPay endlos

  await logEvent(order.id, "BTCPAY_WEBHOOK", { type: event.type, deliveryId: event.deliveryId, redelivery: !!event.isRedelivery });

  switch (event.type) {
    case "InvoiceSettled": {
      // Dem Webhook-Inhalt nicht blind vertrauen: Rechnung direkt bei BTCPay abfragen und abgleichen
      const invoice = await fetchInvoice(event.invoiceId);
      const problem = invoiceMatchesOrder(invoice, order);
      if (problem) {
        await logEvent(order.id, "PAYMENT_REJECTED", { reason: problem });
        notifyPaymentProblem(order, `Bitcoin: ${problem}`);
        return new Response("ok");
      }
      await markPaidAndFulfill(order.id, invoice.id);
      break;
    }
    case "InvoiceExpired":
    case "InvoiceInvalid":
      if (order.status === "PENDING_PAYMENT") {
        await db.order.update({ where: { id: order.id }, data: { status: "CANCELLED", errorMessage: `Bitcoin-Zahlung: ${event.type}` } });
      }
      break;
    // InvoiceReceivedPayment / InvoiceProcessing: Zahlung gesehen, wartet auf Bestätigung → nur protokolliert
  }

  return new Response("ok");
}
