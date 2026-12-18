// Wird von Next.js einmal beim Serverstart aufgerufen. Hier laufen kleine Hintergrundaufgaben.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __reminderTimer?: NodeJS.Timeout };
  if (g.__reminderTimer) return; // nicht doppelt starten (Hot Reload)

  // Logviewer im Admin: console.* zusätzlich im Arbeitsspeicher mitschreiben
  const { installConsoleCapture } = await import("./lib/logBuffer");
  installConsoleCapture();

  // Einstellungen aus dem Admin laden (setzt .env-Überschreibungen) und die Admin-Rolle sicherstellen
  try {
    const { getShopSettings } = await import("./lib/settings");
    const { ensureAdminRole } = await import("./lib/adminSession");
    const s = await getShopSettings();
    await ensureAdminRole();
    if (s.envOverrides.length) console.info(`[settings] Aus dem Admin überschrieben: ${s.envOverrides.join(", ")}`);
    if (s.envBroken.length) console.warn(`[settings] Nicht entschlüsselbar, ignoriert: ${s.envBroken.join(", ")}`);
    if (s.maintenance) console.warn("[settings] Wartungsmodus ist AN: neue Bestellungen gesperrt");
  } catch (err) {
    console.error("[settings] Laden fehlgeschlagen:", err instanceof Error ? err.message : err);
  }

  // Beim Herunterfahren noch nicht gespeicherte Besucherzahlen sichern
  const { flushTrafficOnExit, recordProbe } = await import("./lib/traffic");
  flushTrafficOnExit();
  const { onExploitScan } = await import("./lib/logBuffer");
  onExploitScan((detail) => recordProbe("server-action", detail));

  const { sendDueReminders } = await import("./lib/reminders");
  const run = () =>
    sendDueReminders()
      .then((n) => n > 0 && console.info(`[reminder] ${n} Zahlungserinnerung(en) verschickt`))
      .catch((err) => console.error("[reminder] Fehler:", err));
  g.__reminderTimer = setInterval(run, Number(process.env.REMINDER_INTERVAL_SECONDS ?? 60) * 1000);
  g.__reminderTimer.unref?.();

  // Automatische Löschung abgelaufener Bestellungen (src/lib/retention.ts): kurz nach dem Start, dann stündlich
  const { runRetention } = await import("./lib/retention");
  const purge = () => runRetention().catch((err) => console.error("[retention] Fehler:", err instanceof Error ? err.message : err));
  setTimeout(purge, 60_000).unref?.();
  setInterval(purge, 60 * 60_000).unref?.();
}
