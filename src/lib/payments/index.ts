import type { Order } from "@prisma/client";
import { getShopSettings } from "../settings";
import { btcpayProvider } from "./btcpay";
import { paypalCardProvider, paypalProvider } from "./paypal";
import { stripeProvider } from "./stripe";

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

// Guthaben-Code (src/lib/vouchers.ts): wird direkt in createOrder abgebucht, ohne externe Zahlseite
export const voucherProvider: PaymentProvider = {
  id: "voucher",
  label: "Guthaben-Code",
  hint: "Vorher gekauftes Guthaben einlösen, anonymer als direkt zahlen",
  enabled: () => true,
  async start() {
    throw new Error("Guthaben wird in createOrder abgebucht");
  },
};

// Reihenfolge = Reihenfolge im Bestellformular
const providers: PaymentProvider[] = [paypalProvider, stripeProvider, paypalCardProvider, btcpayProvider, voucherProvider, testProvider];

/** Alle Zahlarten, die im Shop vorkommen können (für den Admin), mit Status. */
export async function paymentProviderStatus() {
  const { disabledPayments } = await getShopSettings();
  return providers
    .filter((p) => p.id !== "test" || p.enabled())
    .map((p) => ({ id: p.id, label: p.label, configured: p.enabled(), switchedOn: !disabledPayments.includes(p.id) }));
}

/** Zahlarten, die Kunden gerade wählen können: eingerichtet UND im Admin nicht abgeschaltet. */
export async function enabledPaymentProviders(): Promise<PaymentProvider[]> {
  const { disabledPayments } = await getShopSettings();
  return providers.filter((p) => p.enabled() && !disabledPayments.includes(p.id));
}

/** Nur für neue Bestellungen. Webhooks und Rücksprünge bestehender Zahlungen laufen auch bei abgeschalteter Zahlart weiter. */
export async function getPaymentProvider(id: string): Promise<PaymentProvider | undefined> {
  return (await enabledPaymentProviders()).find((p) => p.id === id);
}
