import type { Order } from "@prisma/client";

// Löschfristen (ohne Datenbank-Import, damit Seiten und Mails sie nutzen können). Gelöscht wird in src/lib/retention.ts.
// Im FAQ und in TRANSPARENZ.md beschrieben: Fristen nur zusammen mit diesen Texten ändern.

export const RETENTION = {
  /** Tage nach Bereitstellung des Labels */
  labelDays: 14,
  /** Tage nach Bestellung, wenn nie bezahlt wurde */
  unpaidDays: 7,
  /** Tage nach Stornierung */
  cancelledDays: 14,
  /** Solange eine Support-Nachricht jünger ist, wird nicht gelöscht */
  supportQuietDays: 7,
  /** Support-Anfragen ohne Bestellung: Tage nach der letzten Nachricht */
  ticketDays: 30,
} as const;

export const DAY = 86_400_000;

/** Wann diese Bestellung automatisch gelöscht wird (ohne Verlängerung durch Support). null = wird nicht automatisch gelöscht. */
export function deletionDate(o: Pick<Order, "status" | "createdAt" | "updatedAt" | "fulfilledAt">): Date | null {
  if (o.status === "FULFILLED") return new Date((o.fulfilledAt ?? o.updatedAt).getTime() + RETENTION.labelDays * DAY);
  if (o.status === "PENDING_PAYMENT") return new Date(o.createdAt.getTime() + RETENTION.unpaidDays * DAY);
  if (o.status === "CANCELLED") return new Date(o.updatedAt.getTime() + RETENTION.cancelledDays * DAY);
  // PAID / FAILED: wir schulden dem Kunden noch ein Label, das klärt der Admin
  return null;
}

