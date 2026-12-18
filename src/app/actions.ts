"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, logEvent } from "@/lib/db";
import { deleteOrderCompletely, hasShipmentData } from "@/lib/deleteOrder";
import { notifyOrderCreated, notifyOrderDeleted } from "@/lib/notify";
import { markPaidAndFulfill } from "@/lib/fulfillment";
import { getPaymentProvider, testPaymentEnabled } from "@/lib/payments";
import { clientIp, hit } from "@/lib/rateLimit";
import { formatPrice, getProduct } from "@/lib/products";
import { createVoucher, isVoucherPurchase, normalizeCode, redeemVoucher, restoreVoucher } from "@/lib/vouchers";
import { getShopSettings } from "@/lib/settings";
import type { Recipient, Sender } from "@/lib/shipping/types";

const OrderSchema = z
  .object({
    // Optional: leer lassen ist erlaubt, dann gibt es alles nur auf der Danke-Seite
    email: z
      .string()
      .trim()
      .email("Bitte eine gültige E-Mail-Adresse angeben oder das Feld leer lassen")
      .optional()
      .or(z.literal("").transform(() => undefined)),
    productCode: z.string().refine((c) => !!getProduct(c), "Bitte ein Produkt wählen"),
    paymentMethod: z.string().min(1, "Bitte eine Zahlart wählen"),
    toPackstation: z.boolean(),
    name: z.string().trim().min(2, "Name des Empfängers fehlt").max(50),
    street: z.string().trim().max(50).optional(),
    houseNumber: z.string().trim().max(10).optional(),
    lockerId: z.string().trim().optional(),
    postNumber: z.string().trim().optional(),
    postalCode: z.string().trim().regex(/^\d{5}$/, "PLZ muss 5-stellig sein"),
    city: z.string().trim().min(2, "Ort fehlt").max(40),
    terms: z.literal(true, { error: "Bitte bestätige, dass die Sendung keine verbotenen oder gefährlichen Inhalte enthält" }),
  });

// Läuft separat, damit diese Fehler auch angezeigt werden, wenn andere Felder ungültig sind
function addressErrors(v: { toPackstation: boolean; street?: string; houseNumber?: string; lockerId?: string; postNumber?: string }) {
  const errors: Record<string, string> = {};
  if (v.toPackstation) {
    if (!/^\d{3}$/.test(v.lockerId?.trim() ?? "")) errors.lockerId = "Packstation-Nummer ist 3-stellig";
    if (!/^\d{6,10}$/.test(v.postNumber?.trim() ?? "")) errors.postNumber = "Postnummer des Empfängers fehlt";
  } else {
    if (!v.street?.trim()) errors.street = "Straße fehlt";
    if (!v.houseNumber?.trim()) errors.houseNumber = "Hausnummer fehlt";
  }
  return errors;
}

// Eigener Absender (optional). Längen wie im DHL-CSV-Import, damit nichts abgeschnitten wird.
const SenderSchema = z.object({
  name: z.string().trim().min(2, "Name des Absenders fehlt").max(35, "Höchstens 35 Zeichen"),
  name2: z.string().trim().max(35, "Höchstens 35 Zeichen").optional(),
  street: z.string().trim().min(2, "Straße fehlt").max(35, "Höchstens 35 Zeichen"),
  houseNumber: z.string().trim().min(1, "Hausnummer fehlt").max(10, "Höchstens 10 Zeichen"),
  postalCode: z.string().trim().regex(/^\d{5}$/, "PLZ muss 5-stellig sein"),
  city: z.string().trim().min(2, "Ort fehlt").max(35, "Höchstens 35 Zeichen"),
});

const SENDER_FIELDS: Record<keyof Sender, string> = {
  name: "senderName",
  name2: "senderName2",
  street: "senderStreet",
  houseNumber: "senderHouse",
  postalCode: "senderZip",
  city: "senderCity",
};

/** Liest den Absender aus dem Formular. null = unsere Firma; errors mit Formular-Feldnamen. */
function parseSender(formData: FormData): { sender: Sender | null; errors: Record<string, string> } {
  if (formData.get("senderMode") !== "own") return { sender: null, errors: {} };
  const raw = Object.fromEntries(Object.entries(SENDER_FIELDS).map(([k, f]) => [k, (formData.get(f) as string | null) ?? undefined]));
  const parsed = SenderSchema.safeParse(raw);
  if (parsed.success) return { sender: { ...parsed.data, name2: parsed.data.name2 || undefined }, errors: {} };
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) errors[SENDER_FIELDS[issue.path[0] as keyof Sender]] ??= issue.message;
  return { sender: null, errors };
}

export type OrderFormState = { errors?: Record<string, string>; values?: Record<string, string> };

export async function createOrder(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const get = (k: string) => (formData.get(k) as string | null) ?? undefined;
  const values = Object.fromEntries(
    [...formData.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string"),
  ) as Record<string, string>;

  const settings = await getShopSettings();
  if (settings.maintenance) {
    return { errors: { paymentMethod: "Der Shop ist gerade in Wartung. Bitte versuche es später noch einmal." }, values };
  }

  // Massenhaft Bestellungen (und damit Rechnungen bei PayPal/BTCPay) verhindern
  if (!hit(`order:${await clientIp()}`, 15, 60 * 60_000).ok) {
    return { errors: { paymentMethod: "Zu viele Bestellungen in kurzer Zeit. Bitte versuche es später noch einmal." }, values };
  }
  const raw = {
    email: get("email"),
    productCode: get("productCode"),
    paymentMethod: get("paymentMethod"),
    toPackstation: formData.get("toPackstation") === "on",
    name: get("name"),
    street: get("street"),
    houseNumber: get("houseNumber"),
    lockerId: get("lockerId"),
    postNumber: get("postNumber"),
    postalCode: get("postalCode"),
    city: get("city"),
    terms: formData.get("terms") === "on",
  };
  const parsed = OrderSchema.safeParse(raw);
  const senderResult = parseSender(formData);
  const errors = { ...addressErrors(raw), ...senderResult.errors };

  if (!parsed.success || Object.keys(errors).length > 0) {
    for (const issue of parsed.error?.issues ?? []) errors[String(issue.path[0])] ??= issue.message;
    return { errors, values };
  }

  const v = parsed.data;
  const product = getProduct(v.productCode)!;
  if (settings.disabledProducts.includes(product.code)) return { errors: { productCode: "Dieses Produkt ist gerade nicht verfügbar" }, values };
  const payment = await getPaymentProvider(v.paymentMethod);
  if (!payment) return { errors: { paymentMethod: "Diese Zahlart ist nicht verfügbar" }, values };

  if (!product.packstation && v.toPackstation) {
    return { errors: { toPackstation: `${product.name} kann nicht an eine Packstation gehen` }, values };
  }

  // Guthaben-Code: vorab prüfen (Format), abgebucht wird erst nach allen anderen Prüfungen
  const voucherCode = payment.id === "voucher" ? get("voucherCode") ?? "" : null;
  if (voucherCode !== null && !normalizeCode(voucherCode)) {
    return { errors: { voucherCode: "Bitte einen gültigen Guthaben-Code eingeben (PL-XXXXX-XXXXX-XXXXX-XXXXX)" }, values };
  }

  const recipient: Recipient = {
    name: v.name,
    street: v.street ?? "",
    houseNumber: v.houseNumber ?? "",
    postalCode: v.postalCode,
    city: v.city,
    packstation: v.toPackstation ? { lockerId: v.lockerId!, postNumber: v.postNumber! } : undefined,
  };

  if (voucherCode !== null) return payWithVoucher(voucherCode, product, recipient, senderResult.sender, v.email, values);

  const order = await db.order.create({
    data: {
      publicToken: randomBytes(24).toString("base64url"),
      email: v.email?.toLowerCase() ?? null,
      productCode: product.code,
      priceCents: product.priceCents,
      recipientJson: JSON.stringify(recipient),
      senderJson: senderResult.sender ? JSON.stringify(senderResult.sender) : null,
      paymentProvider: payment.id,
    },
  });
  await logEvent(order.id, "ORDER_CREATED", { product: product.code, priceCents: product.priceCents, ownSender: !!senderResult.sender });

  let start;
  try {
    start = await payment.start(order);
  } catch (err) {
    // Zahlungsanbieter nicht erreichbar: Bestellung als fehlgeschlagen markieren, Kunde kann es erneut versuchen
    const message = err instanceof Error ? err.message : String(err);
    await db.order.update({ where: { id: order.id }, data: { status: "CANCELLED", errorMessage: message } });
    await logEvent(order.id, "PAYMENT_START_FAILED", { provider: payment.id, message });
    return { errors: { paymentMethod: "Die Zahlung konnte gerade nicht gestartet werden. Bitte versuche es gleich noch einmal oder wähle eine andere Zahlart." }, values };
  }
  await db.order.update({ where: { id: order.id }, data: { paymentRef: start.ref, paymentUrl: start.paymentUrl ?? null } });
  await logEvent(order.id, "PAYMENT_STARTED", { provider: payment.id, ref: start.ref });
  notifyOrderCreated(order);

  redirect(start.redirectUrl);
}

/**
 * Bezahlen mit Guthaben-Code. Gespeichert wird an der Bestellung nur "voucher" als Zahlart, NIE der Code:
 * So lässt sich später nicht nachvollziehen, welcher (mit PayPal/Karte gekaufte) Code welche Bestellung bezahlt hat.
 */
async function payWithVoucher(
  code: string,
  product: NonNullable<ReturnType<typeof getProduct>>,
  recipient: Recipient,
  sender: Sender | null,
  email: string | undefined,
  values: Record<string, string>,
): Promise<OrderFormState> {
  // Codes durchprobieren verhindern (zusätzlich zu 100 Bit Zufall)
  if (!hit(`voucher:${await clientIp()}`, 20, 15 * 60_000).ok) {
    return { errors: { voucherCode: "Zu viele Versuche. Bitte in 15 Minuten noch einmal." }, values };
  }
  const r = await redeemVoucher(code, product.priceCents);
  if (!r.ok) {
    return {
      errors: {
        voucherCode:
          r.balance === null
            ? "Diesen Code gibt es nicht (oder er ist aufgebraucht)"
            : `Das Guthaben reicht nicht: noch ${formatPrice(r.balance)}, gebraucht ${formatPrice(product.priceCents)}`,
      },
      values,
    };
  }

  let order;
  try {
    order = await db.order.create({
      data: {
        publicToken: randomBytes(24).toString("base64url"),
        email: email?.toLowerCase() ?? null,
        productCode: product.code,
        priceCents: product.priceCents,
        recipientJson: JSON.stringify(recipient),
        senderJson: sender ? JSON.stringify(sender) : null,
        paymentProvider: "voucher",
      },
    });
  } catch (err) {
    // Bestellung konnte nicht angelegt werden: Betrag zurück auf den Code
    await restoreVoucher(code, product.priceCents);
    throw err;
  }
  await logEvent(order.id, "ORDER_CREATED", { product: product.code, priceCents: product.priceCents, ownSender: !!sender });
  // Ab hier ist bezahlt; Fehler beim Label landen wie sonst als FAILED beim Admin
  await markPaidAndFulfill(order.id, "Guthaben");
  redirect(`/order/${order.publicToken}`);
}

/** Nur für die Testzahlart: bestätigt die Zahlung per Klick. */
export async function confirmTestPayment(formData: FormData) {
  if (!testPaymentEnabled()) throw new Error("Testzahlart ist deaktiviert");
  const token = String(formData.get("token"));
  const order = await db.order.findUnique({ where: { publicToken: token } });
  if (!order || order.paymentProvider !== "test") throw new Error("Bestellung nicht gefunden");

  await markPaidAndFulfill(order.id, order.paymentRef ?? `test_${order.id}`);
  redirect(`/order/${token}`);
}

export type DeleteOrderState = { error?: string };

/**
 * Kunde löscht seine Bestellung über den Bestell-Link (der Token ist der einzige Nachweis).
 * Ohne Sendungsnummer/Label muss zusätzlich "delete" eingetippt werden – auch serverseitig geprüft.
 */
export async function deleteOrderByCustomer(_prev: DeleteOrderState, formData: FormData): Promise<DeleteOrderState> {
  if (!hit(`delete:${await clientIp()}`, 20, 60 * 60_000).ok) return { error: "Zu viele Versuche. Bitte später erneut." };
  const token = String(formData.get("token") ?? "");
  const order = await db.order.findUnique({ where: { publicToken: token } });
  if (!order) return { error: "Bestellung nicht gefunden (vielleicht schon gelöscht)" };

  if (!hasShipmentData(order) && String(formData.get("confirmText") ?? "").trim().toLowerCase() !== "delete") {
    return { error: "Bitte zur Bestätigung „delete“ eintippen" };
  }

  // Verteiler informieren (ohne Kundendaten), z. B. damit kein Label mehr für eine gelöschte Bestellung gekauft wird
  // Mit Guthaben bezahlt, aber noch kein Label: Betrag als neuen Code gutschreiben (ohne Bezug zum alten Code)
  const credit =
    order.paymentProvider === "voucher" && !hasShipmentData(order) && ["PAID", "FAILED"].includes(order.status)
      ? await createVoucher(order.priceCents)
      : null;
  if (!isVoucherPurchase(order.productCode)) {
    notifyOrderDeleted({ productCode: order.productCode, priceCents: order.priceCents, status: order.status, hadLabel: hasShipmentData(order) });
  }
  await deleteOrderCompletely(order.id);
  revalidatePath("/admin");
  // Code nur hinter "#": wird nicht an den Server geschickt und landet in keinem Log
  redirect(credit ? `/order/geloescht#gutschrift=${credit}` : "/order/geloescht");
}
