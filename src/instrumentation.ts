// Wird von Next.js einmal beim Serverstart aufgerufen. Hier laufen kleine Hintergrundaufgaben.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __reminderTimer?: NodeJS.Timeout };
  if (g.__reminderTimer) return; // nicht doppelt starten (Hot Reload)

  const { sendDueReminders } = await import("./lib/reminders");
  const run = () =>
    sendDueReminders()
      .then((n) => n > 0 && console.info(`[reminder] ${n} Zahlungserinnerung(en) verschickt`))
      .catch((err) => console.error("[reminder] Fehler:", err));
  g.__reminderTimer = setInterval(run, Number(process.env.REMINDER_INTERVAL_SECONDS ?? 60) * 1000);
  g.__reminderTimer.unref?.();
}
