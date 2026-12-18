import { audit } from "./audit";
import { db } from "./db";
import { deleteOrderCompletely, deleteTicketCompletely } from "./deleteOrder";
import { DAY, RETENTION } from "./retentionRules";
import { purgeOldVouchers } from "./vouchers";

export { RETENTION, deletionDate } from "./retentionRules";

// Automatische Löschung: Bestelldaten bleiben nur so lange, wie sie für Label, Zustellung und Support gebraucht werden.
// Gelöscht wird endgültig und vollständig (deleteOrderCompletely), ohne Archiv. Fristen: src/lib/retentionRules.ts

const daysAgo = (days: number, now: number) => new Date(now - days * DAY);

/** Fällige Bestellungen und alte Support-Anfragen löschen. Gibt die Anzahl zurück. */
export async function runRetention(now = Date.now()): Promise<{ orders: number; tickets: number }> {
  const label = daysAgo(RETENTION.labelDays, now);
  const due = await db.order.findMany({
    where: {
      OR: [
        { status: "FULFILLED", fulfilledAt: { lt: label } },
        { status: "FULFILLED", fulfilledAt: null, updatedAt: { lt: label } },
        { status: "PENDING_PAYMENT", createdAt: { lt: daysAgo(RETENTION.unpaidDays, now) } },
        { status: "CANCELLED", updatedAt: { lt: daysAgo(RETENTION.cancelledDays, now) } },
      ],
      // Laufender Support-Fall: warten, bis er eine Woche ruht
      NOT: { tickets: { some: { messages: { some: { createdAt: { gt: daysAgo(RETENTION.supportQuietDays, now) } } } } } },
    },
    select: { id: true, status: true },
    take: 200,
  });

  const byStatus: Record<string, number> = {};
  let orders = 0;
  for (const o of due) {
    try {
      await deleteOrderCompletely(o.id);
      orders++;
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    } catch (err) {
      console.error("[retention] Löschen fehlgeschlagen:", o.id.slice(-8), err instanceof Error ? err.message : err);
    }
  }

  const tickets = await db.supportTicket.findMany({
    where: { orderId: null, updatedAt: { lt: daysAgo(RETENTION.ticketDays, now) }, NOT: { messages: { some: { createdAt: { gt: daysAgo(RETENTION.ticketDays, now) } } } } },
    select: { id: true },
    take: 200,
  });
  for (const t of tickets) await deleteTicketCompletely(t.id).catch((err) => console.error("[retention] Ticket:", err));

  const vouchers = await purgeOldVouchers(now);

  if (orders || tickets.length || vouchers) {
    const parts = [
      byStatus.FULFILLED && `${byStatus.FULFILLED} mit Label`,
      byStatus.PENDING_PAYMENT && `${byStatus.PENDING_PAYMENT} unbezahlt`,
      byStatus.CANCELLED && `${byStatus.CANCELLED} storniert`,
      tickets.length && `${tickets.length} Support-Anfrage(n) ohne Bestellung`,
      vouchers && `${vouchers} unbenutzte(r) Guthaben-Code(s) nach 3 Jahren`,
    ].filter(Boolean);
    await audit(null, "AUTO_DELETED", parts.join(", "));
  }
  return { orders, tickets: tickets.length };
}
