import { rm } from "node:fs/promises";
import { refreshBatchStatus } from "./batches";
import { db } from "./db";

/** Bestellung hat bereits Sendungsnummer oder Label? Sonst muss der Kunde beim Löschen "delete" eintippen. */
export function hasShipmentData(order: { shipmentNo: string | null; labelPath: string | null }) {
  return !!(order.shipmentNo || order.labelPath);
}

/**
 * Löscht eine Bestellung mit allem, was dazugehört: Protokoll, Support-Anfragen samt Nachrichten,
 * Label-Datei und die Zuordnung im Sammelauftrag. Danach ist nichts mehr über sie gespeichert.
 * Externe Kopien (BTCPay-Rechnung, Kauf bei DHL, heruntergeladene CSVs) liegen außerhalb dieser App.
 */
export async function deleteOrderCompletely(orderId: string) {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return;

  await db.$transaction(async (tx) => {
    // SQLite markiert gelöschte Zeilen nur als frei, die Daten blieben in der Datei lesbar.
    // secure_delete überschreibt sie mit Nullen (gilt für diese Verbindung, die Transaktion hält sie fest).
    if (process.env.DATABASE_URL?.startsWith("file:")) await tx.$queryRawUnsafe("PRAGMA secure_delete = ON");
    await tx.supportMessage.deleteMany({ where: { ticket: { orderId } } });
    await tx.supportTicket.deleteMany({ where: { orderId } });
    await tx.orderEvent.deleteMany({ where: { orderId } });
    await tx.order.delete({ where: { id: orderId } });
  });

  if (order.labelPath) await rm(order.labelPath, { force: true });
  if (order.batchId) await refreshBatchStatus(order.batchId);
}

/** Support-Anfrage ohne Bestellung samt Nachrichten löschen. */
export async function deleteTicketCompletely(ticketId: string) {
  await db.$transaction(async (tx) => {
    if (process.env.DATABASE_URL?.startsWith("file:")) await tx.$queryRawUnsafe("PRAGMA secure_delete = ON");
    await tx.supportMessage.deleteMany({ where: { ticketId } });
    await tx.supportTicket.delete({ where: { id: ticketId } });
  });
}
