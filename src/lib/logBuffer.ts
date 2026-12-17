import { format } from "node:util";

// Server-Log für den Logviewer im Admin: Alles, was über console.* ausgegeben wird (eigene Meldungen, Fehler von Next.js,
// Bestellereignisse), landet zusätzlich in einem Ringpuffer im Arbeitsspeicher. Nichts davon wird gespeichert;
// nach einem Neustart ist der Puffer leer. Die normale Ausgabe (docker compose logs) bleibt unverändert.

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogEntry = { seq: number; ts: number; level: LogLevel; text: string };

const MAX_ENTRIES = 3000;
const MAX_TEXT = 4000;

type Buffer = { entries: LogEntry[]; seq: number; installed: boolean; onExploitScan?: (detail: string) => void };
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
      // Next.js meldet ungültige Server-Action-IDs (typisch für Exploit-Scanner) mit langem Stacktrace.
      // Stattdessen eine kurze Sicherheitsmeldung (src/lib/security.ts) und Zählung auf der Traffic-Seite.
      const first = args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : "")).join(" ");
      if (buf.onExploitScan && first.includes("Server Reference ID did not match the expected format")) {
        const received = first.match(/Received (.{0,100})\./)?.[1] ?? "";
        try {
          buf.onExploitScan(`ungültige Server-Reference ${received}`.trim());
          return;
        } catch {}
      }
      original(...args);
      try {
        pushLog(level, format(...args));
      } catch {}
    };
  }
  pushLog("info", "[log] Server gestartet, Logviewer aktiv");
}

/** Wird in instrumentation.ts gesetzt: zählt ungültige Server-Action-Anfragen als Angriffsversuch. */
export function onExploitScan(fn: (detail: string) => void) {
  buf.onExploitScan = fn;
}

/** Einträge nach einer bestimmten Nummer (für das Nachladen im Browser). */
export function logsAfter(after: number): { entries: LogEntry[]; last: number; capturing: boolean } {
  const entries = after > 0 ? buf.entries.filter((e) => e.seq > after) : buf.entries.slice();
  return { entries, last: buf.seq, capturing: buf.installed };
}
