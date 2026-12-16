import type { Order } from "@prisma/client";
import { btcpayProvider } from "./btcpay";
import { paypalCardProvider, paypalProvider } from "./paypal";

export type PaymentStart = {
  ref: string;
  // Wohin der Kunde nach dem Bestellen geschickt wird
  redirectUrl: string;
  // Externe Zahlseite, falls der Kunde später zurückkehren will (z. B. BTCPay-Rechnung)
  paymentUrl?: string;
};

export interface PaymentProvider {
  id: string;
  label: string;
  /** Kurzer Hinweis unter dem Namen im Bestellformular */
  hint?: string;
  enabled(): boolean;
  start(order: Order): Promise<PaymentStart>;
}

/**
 * Testzahlart an? In einem Produktions-Build (npm run build/start) nie, egal was in der .env steht –
 * sonst könnte jeder kostenlos echte Labels bestellen.
 */
export function testPaymentEnabled(): boolean {
  return process.env.ENABLE_TEST_PAYMENT === "true" && process.env.NODE_ENV !== "production";
}

// Testzahlart: leitet auf eine Seite, auf der man die Zahlung per Klick bestätigt.
const testProvider: PaymentProvider = {
  id: "test",
  label: "Testzahlung",
  hint: "Immer erfolgreich, nur zum Ausprobieren",
  enabled: testPaymentEnabled,
  async start(order) {
    return {
      ref: `test_${order.id}`,
      redirectUrl: `/checkout/test/${order.publicToken}`,
    };
  },
};

// Reihenfolge = Reihenfolge im Bestellformular
const providers: PaymentProvider[] = [paypalProvider, paypalCardProvider, btcpayProvider, testProvider];

export function enabledPaymentProviders(): PaymentProvider[] {
  return providers.filter((p) => p.enabled());
}

export function getPaymentProvider(id: string): PaymentProvider | undefined {
  return enabledPaymentProviders().find((p) => p.id === id);
}
