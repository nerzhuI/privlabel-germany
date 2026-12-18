import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, logEvent } from "./db";
import { mailCustomerLabelReady, mailCustomerPaid, notifyOrderPaid } from "./notify";
import { getProduct } from "./products";
import { getShippingProvider } from "./shipping";
import { createVoucher, isVoucherPurchase, voucherPurchaseCents } from "./vouchers";
import type { Recipient, Sender } from "./shipping/types";

const STORAGE_DIR = path.join(process.cwd(), "storage", "labels");

/** Markiert eine Bestellung als bezahlt und erzeugt danach Sendungsnummer + Label. */
export async function markPaidAndFulfill(orderId: string, paymentRef: string) {
  // Nur von PENDING_PAYMENT auf PAID wechseln, damit doppelte Bestätigungen kein zweites Label erzeugen
  const updated = await db.order.updateMany({
    where: { id: orderId, status: "PENDING_PAYMENT" },
    data: { status: "PAID", paymentRef },
  });
  if (updated.count === 0) return;
  await logEvent(orderId, "PAYMENT_CONFIRMED", { paymentRef });
  const paid = await db.order.findUniqueOrThrow({ where: { id: orderId } });

  // Guthaben-Kauf: statt eines Labels einen Code ausgeben. Keine Mails (beim Kauf wird keine E-Mail abgefragt).
  if (isVoucherPurchase(paid.productCode)) {
    const code = await createVoucher(voucherPurchaseCents(paid.productCode));
    await db.order.update({ where: { id: orderId }, data: { status: "FULFILLED", voucherCode: code, fulfilledAt: new Date() } });
    await logEvent(orderId, "VOUCHER_ISSUED");
    return;
  }

  mailCustomerPaid(paid);
  notifyOrderPaid(paid);

  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const product = getProduct(order.productCode);
  if (product && getShippingProvider(product.kind).id === "manual") {
    // Label wird von Hand gekauft und im Admin hochgeladen (attachManualLabel)
    await logEvent(orderId, "AWAITING_LABEL");
    return;
  }

  await fulfill(orderId);
}

const LABEL_TYPES: Record<string, { ext: string; magic: number[] }> = {
  "application/pdf": { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
};
export const MAX_LABEL_BYTES = 10 * 1024 * 1024;

/** Sendungsnummer normalisieren: Leerzeichen raus, nur Buchstaben/Ziffern erlaubt. */
export function normalizeShipmentNo(input: string): string | null {
  const v = input.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{8,40}$/.test(v) ? v : null;
}

/**
 * Manuell gekauftes Label an eine bezahlte Bestellung hängen.
 * Ohne Datei bleibt ein vorhandenes Label erhalten (z. B. nur Sendungsnummer korrigieren).
 */
export async function attachManualLabel(orderId: string, shipmentNo: string | null, file?: { bytes: Buffer; type: string }) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  // Päckchen haben keine Sendungsverfolgung, dort ist die Nummer optional
  if (!shipmentNo && getProduct(order.productCode)?.tracking !== false) throw new Error("Sendungsnummer fehlt");
  if (order.status !== "PAID" && order.status !== "FULFILLED" && order.status !== "FAILED") {
    throw new Error("Label kann nur für bezahlte Bestellungen hinterlegt werden");
  }

  let labelPath = order.labelPath;
  if (file) {
    const t = LABEL_TYPES[file.type];
    if (!t || !t.magic.every((b, i) => file.bytes[i] === b)) throw new Error("Nur PDF, PNG oder JPG erlaubt");
    if (file.bytes.length > MAX_LABEL_BYTES) throw new Error("Datei ist größer als 10 MB");
    await mkdir(STORAGE_DIR, { recursive: true });
    const newPath = path.join(STORAGE_DIR, `${order.id}.${t.ext}`);
    await writeFile(newPath, file.bytes);
    if (labelPath && labelPath !== newPath) await rm(labelPath, { force: true });
    labelPath = newPath;
  }
  if (!labelPath) throw new Error("Bitte die Label-Datei hochladen");

  const replaced = order.status === "FULFILLED";
  try {
    await db.order.update({
      where: { id: order.id },
      data: { status: "FULFILLED", shippingProvider: "manual", shipmentNo, labelPath, errorMessage: null, fulfilledAt: new Date() },
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") throw new Error("Diese Sendungsnummer ist schon einer anderen Bestellung zugeordnet");
    throw err;
  }
  // Kunde nur beim ersten Label benachrichtigen, nicht bei jeder Korrektur
  if (!replaced) mailCustomerLabelReady(await db.order.findUniqueOrThrow({ where: { id: order.id } }));
  await logEvent(order.id, replaced ? "LABEL_UPDATED" : "SHIPMENT_CREATED", {
    provider: "manual",
    shipmentNo,
    previousShipmentNo: replaced ? order.shipmentNo : undefined,
    file: file ? path.basename(labelPath) : undefined,
  });
}

export async function fulfill(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const product = getProduct(order.productCode);
  if (!product) throw new Error(`Unbekanntes Produkt ${order.productCode}`);

  const provider = getShippingProvider(product.kind);

  try {
    const result = await provider.createShipment({
      reference: `ORD-${order.id}`,
      product,
      recipient: JSON.parse(order.recipientJson) as Recipient,
      sender: order.senderJson ? (JSON.parse(order.senderJson) as Sender) : undefined,
    });

    await mkdir(STORAGE_DIR, { recursive: true });
    let labelPath: string | null = null;
    if (result.labelPdf) {
      labelPath = path.join(STORAGE_DIR, `${order.id}.pdf`);
      await writeFile(labelPath, result.labelPdf);
    }

    await db.order.update({
      where: { id: order.id },
      data: {
        status: "FULFILLED",
        shippingProvider: provider.id,
        shipmentNo: result.shipmentNo,
        labelPath,
        errorMessage: null,
        fulfilledAt: new Date(),
      },
    });
    mailCustomerLabelReady(await db.order.findUniqueOrThrow({ where: { id: order.id } }));
    await logEvent(order.id, "SHIPMENT_CREATED", {
      provider: provider.id,
      shipmentNo: result.shipmentNo,
      raw: result.raw,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.order.update({ where: { id: order.id }, data: { status: "FAILED", errorMessage: message } });
    await logEvent(order.id, "SHIPMENT_FAILED", { message });
  }
}
