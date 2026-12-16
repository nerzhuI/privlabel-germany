import { db } from "./db";
import { mailCustomerPaymentReminder } from "./notify";

// Zahlungserinnerung: einmal pro unbezahlter Bestellung mit E-Mail, PAYMENT_REMINDER_MINUTES (Standard 10) nach dem Anlegen.
// Läuft im Server-Prozess (src/instrumentation.ts) einmal pro Minute.

const MAX_AGE_HOURS = 24; // ältere Bestellungen nicht mehr anschreiben (z. B. nach längerem Ausfall)

export async function sendDueReminders(now = new Date()): Promise<number> {
  const minutes = Number(process.env.PAYMENT_REMINDER_MINUTES ?? 10);
  if (!(minutes > 0)) return 0; // 0 oder ungültig = aus
  const due = await db.order.findMany({
    where: {
      status: "PENDING_PAYMENT",
      email: { not: null },
      reminderSentAt: null,
      paymentProvider: { not: "test" },
      createdAt: { lte: new Date(now.getTime() - minutes * 60_000), gte: new Date(now.getTime() - MAX_AGE_HOURS * 3600_000) },
    },
    take: 50,
  });
  let sent = 0;
  for (const order of due) {
    // Erst "reservieren", dann senden: verhindert doppelte Mails, falls zwei Durchläufe überlappen
    const claimed = await db.order.updateMany({ where: { id: order.id, reminderSentAt: null, status: "PENDING_PAYMENT" }, data: { reminderSentAt: now } });
    if (claimed.count === 0) continue;
    await mailCustomerPaymentReminder(order);
    sent++;
  }
  return sent;
}
