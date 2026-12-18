"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db, logEvent } from "@/lib/db";
import { deleteOrderCompletely } from "@/lib/deleteOrder";
import { enabledPaymentProviders } from "@/lib/payments";
import { formatPrice } from "@/lib/products";
import { clientIp, hit } from "@/lib/rateLimit";
import { getShopSettings } from "@/lib/settings";
import { isVoucherPurchase, VOUCHER_AMOUNTS, voucherBalance, voucherProductCode } from "@/lib/vouchers";

export type BuyState = { error?: string; amount?: string; paymentMethod?: string };

/** Guthaben kaufen: legt eine Kauf-Bestellung ohne Empfänger und ohne E-Mail an und startet die Zahlung. */
export async function buyVoucher(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const amount = Number(formData.get("amount"));
  const method = String(formData.get("paymentMethod") ?? "");
  const keep = { amount: String(amount), paymentMethod: method };

  if ((await getShopSettings()).maintenance) return { ...keep, error: "Der Shop ist gerade in Wartung. Bitte versuche es später noch einmal." };
  if (!(VOUCHER_AMOUNTS as readonly number[]).includes(amount)) return { ...keep, error: "Bitte einen Betrag wählen" };
  const payment = (await enabledPaymentProviders()).find((p) => p.id === method && p.id !== "voucher");
  if (!payment) return { ...keep, error: "Bitte eine Zahlart wählen" };
  if (!hit(`order:${await clientIp()}`, 15, 60 * 60_000).ok) return { ...keep, error: "Zu viele Bestellungen in kurzer Zeit. Bitte später noch einmal." };

  const order = await db.order.create({
    data: {
      publicToken: randomBytes(24).toString("base64url"),
      productCode: voucherProductCode(amount),
      priceCents: amount,
      // Kein Empfänger, keine E-Mail: Ein Guthaben-Kauf verrät nichts über spätere Sendungen
      recipientJson: "{}",
      paymentProvider: payment.id,
    },
  });
  await logEvent(order.id, "ORDER_CREATED", { product: order.productCode, priceCents: amount });

  let start;
  try {
    start = await payment.start(order);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.order.update({ where: { id: order.id }, data: { status: "CANCELLED", errorMessage: message } });
    await logEvent(order.id, "PAYMENT_START_FAILED", { provider: payment.id, message });
    return { ...keep, error: "Die Zahlung konnte gerade nicht gestartet werden. Bitte versuche es gleich noch einmal oder wähle eine andere Zahlart." };
  }
  await db.order.update({ where: { id: order.id }, data: { paymentRef: start.ref, paymentUrl: start.paymentUrl ?? null } });
  await logEvent(order.id, "PAYMENT_STARTED", { provider: payment.id, ref: start.ref });
  redirect(start.redirectUrl);
}

export type BalanceState = { error?: string; balance?: string };

/** Restguthaben abfragen. */
export async function checkBalance(_prev: BalanceState, formData: FormData): Promise<BalanceState> {
  if (!hit(`voucher:${await clientIp()}`, 20, 15 * 60_000).ok) return { error: "Zu viele Versuche. Bitte in 15 Minuten noch einmal." };
  const cents = await voucherBalance(String(formData.get("code") ?? ""));
  return cents === null ? { error: "Diesen Code gibt es nicht (oder er ist aufgebraucht)" } : { balance: formatPrice(cents) };
}

/**
 * Kauf-Bestellung löschen, sobald der Kunde den Code notiert hat. Danach gibt es bei uns keine Verbindung mehr
 * zwischen der Zahlung (PayPal/Karte/Bitcoin) und dem Code. Der Code selbst bleibt gültig.
 */
export async function deleteVoucherPurchase(formData: FormData) {
  const order = await db.order.findUnique({ where: { publicToken: String(formData.get("token") ?? "") } });
  // Nur nach ausgegebenem Code: Eine offene Zahlung, die nach dem Löschen noch eingeht, ließe sich nicht mehr zuordnen
  if (order && isVoucherPurchase(order.productCode) && order.status === "FULFILLED") await deleteOrderCompletely(order.id);
  redirect("/guthaben?kauf=geloescht");
}
