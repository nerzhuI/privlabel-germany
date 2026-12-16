import { format } from "node:util";

// Server-Log für den Logviewer im Admin: Alles, was über console.* ausgegeben wird (eigene Meldungen, Fehler von Next.js,
// Bestellereignisse), landet zusätzlich in einem Ringpuffer im Arbeitsspeicher. Nichts davon wird gespeichert;
// nach einem Neustart ist der Puffer leer. Die normale Ausgabe (docker compose logs) bleibt unverändert.

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogEntry = { seq: number; ts: number; level: LogLevel; text: string };

const MAX_ENTRIES = 3000;
const MAX_TEXT = 4000;

type Buffer = { entries: LogEntry[]; seq: number; installed: boolean };
const g = globalThis as unknown as { __logBuffer?: Buffer };
const buf: Buffer = (g.__logBuffer ??= { entries: [], seq: 0, installed: false });

const ANSI = /\u001b\[[0-9;]*m/g;

export function pushLog(level: LogLevel, text: string) {
  const clean = text.replace(ANSI, "");
  buf.entries.push({ seq: ++buf.seq, ts: Date.now(), level, text: clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT)} …` : clean });
  if (buf.entries.length > MAX_ENTRIES) buf.entries.splice(0, buf.entries.length - MAX_ENTRIES);
}

/** Einmal beim Serverstart: console.* zusätzlich in den Puffer schreiben. */
export function installConsoleCapture() {
  if (buf.installed) return;
  buf.installed = true;
  const map: [keyof Console, LogLevel][] = [
    ["log", "info"],
    ["info", "info"],
    ["warn", "warn"],
    ["error", "error"],
    ["debug", "debug"],
  ];
  for (const [method, level] of map) {
    const original = (console[method] as (...args: unknown[]) => void).bind(console);
    (console as unknown as Record<string, unknown>)[method] = (...args: unknown[]) => {
      original(...args);
      try {
        pushLog(level, format(...args));
      } catch {}
    };
  }
  pushLog("info", "[log] Server gestartet, Logviewer aktiv");
}

/** Einträge nach einer bestimmten Nummer (für das Nachladen im Browser). */
export function logsAfter(after: number): { entries: LogEntry[]; last: number; capturing: boolean } {
  const entries = after > 0 ? buf.entries.filter((e) => e.seq > after) : buf.entries.slice();
  return { entries, last: buf.seq, capturing: buf.installed };
}
