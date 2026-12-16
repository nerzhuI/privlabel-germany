import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order } from "@prisma/client";
import type { PaymentProvider } from "./index";

// Bitcoin über BTCPay Server (Greenfield API).
// Doku: https://docs.btcpayserver.org/API/Greenfield/v1/
//
// Ablauf: Rechnung in EUR anlegen → Kunde zahlt auf der BTCPay-Seite → BTCPay ruft unseren
// Webhook auf → wir fragen die Rechnung erneut ab und starten bei "Settled" die Sendung.
// Das Geld landet direkt in der Wallet, die im BTCPay-Store hinterlegt ist.

type Invoice = {
  id: string;
  status: "New" | "Processing" | "Expired" | "Invalid" | "Settled";
  amount: string;
  currency: string;
  checkoutLink: string;
  metadata?: { orderId?: string };
};

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}

const base = () => `${env("BTCPAY_URL").replace(/\/$/, "")}/api/v1/stores/${env("BTCPAY_STORE_ID")}`;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: { Authorization: `token ${env("BTCPAY_API_KEY")}`, "Content-Type": "application/json", Accept: "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`BTCPay-Fehler ${path} (HTTP ${res.status}): ${JSON.stringify(data)}`);
  return data as T;
}

export const btcpayProvider: PaymentProvider = {
  id: "btcpay",
  label: "Bitcoin",
  hint: "On-Chain oder Lightning, über BTCPay Server",
  enabled: () => !!(process.env.BTCPAY_URL && process.env.BTCPAY_STORE_ID && process.env.BTCPAY_API_KEY && process.env.BTCPAY_WEBHOOK_SECRET),

  async start(order: Order) {
    const appUrl = env("APP_URL").replace(/\/$/, "");
    const invoice = await api<Invoice>("/invoices", {
      method: "POST",
      body: JSON.stringify({
        amount: (order.priceCents / 100).toFixed(2),
        currency: "EUR",
        // Bewusst nur die Bestell-ID, keine Kundendaten
        metadata: { orderId: order.id },
        checkout: {
          redirectURL: `${appUrl}/order/${order.publicToken}`,
          redirectAutomatically: true,
          // MediumSpeed = 1 Bestätigung. HighSpeed (0 Bestätigungen) ist schneller, aber anfällig für Double-Spends.
          speedPolicy: process.env.BTCPAY_SPEED_POLICY ?? "MediumSpeed",
          expirationMinutes: Number(process.env.BTCPAY_EXPIRATION_MINUTES ?? 30),
          defaultLanguage: "de-DE",
        },
      }),
    });
    return { ref: invoice.id, redirectUrl: invoice.checkoutLink, paymentUrl: invoice.checkoutLink };
  },
};

/** Prüft die Signatur eines BTCPay-Webhooks (Header "BTCPay-Sig: sha256=<hex>"). */
export function verifyBtcpaySignature(rawBody: string, header: string | null): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", env("BTCPAY_WEBHOOK_SECRET")).update(rawBody, "utf8").digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function fetchInvoice(invoiceId: string): Promise<Invoice> {
  return api<Invoice>(`/invoices/${encodeURIComponent(invoiceId)}`);
}

/** Bezahlt nur, wenn Rechnung erledigt ist und exakt zur Bestellung passt. */
export function invoiceMatchesOrder(invoice: Invoice, order: Order): string | null {
  if (invoice.status !== "Settled") return `Rechnung hat Status ${invoice.status}`;
  if (invoice.id !== order.paymentRef) return "Rechnungs-ID passt nicht zur Bestellung";
  if (invoice.metadata?.orderId !== order.id) return "Bestell-ID in der Rechnung passt nicht";
  if (invoice.currency !== "EUR") return `Falsche Währung ${invoice.currency}`;
  if (Math.round(Number(invoice.amount) * 100) !== order.priceCents) return `Betrag ${invoice.amount} passt nicht`;
  return null;
}
