"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LogEntry, LogLevel } from "@/lib/logBuffer";

const INTERVALS = [1, 2, 5, 10, 30];
const MAX_KEPT = 3000;
const LEVEL_STYLE: Record<LogLevel, string> = {
  debug: "text-mint/35",
  info: "text-mint/75",
  warn: "text-amber-300",
  error: "text-danger",
};

/** Fragt das Server-Log alle x Sekunden ab. Taste s: Mitscrollen an/aus. */
export function LogViewer() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [seconds, setSeconds] = useState(2);
  const [follow, setFollow] = useState(true);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"ok" | "error" | "loading">("loading");
  const [lastPoll, setLastPoll] = useState<number | null>(null);
  const last = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/logs?after=${last.current}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { entries: LogEntry[]; last: number };
      // Server neu gestartet: Nummern beginnen von vorn
      if (data.last < last.current) {
        last.current = 0;
        setEntries([]);
        return;
      }
      last.current = data.last;
      // Nur wirklich neue Zeilen anhängen (zwei Abfragen können sich überschneiden)
      if (data.entries.length)
        setEntries((prev) => {
          const newest = prev.length ? prev[prev.length - 1].seq : 0;
          const fresh = data.entries.filter((e) => e.seq > newest);
          return fresh.length ? [...prev, ...fresh].slice(-MAX_KEPT) : prev;
        });
      setStatus("ok");
    } catch {
      setStatus("error");
    }
    setLastPoll(Date.now());
  }, [router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      await poll();
      if (!stopped) timer = setTimeout(loop, seconds * 1000);
    };
    loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [poll, seconds]);

  // Taste s: Mitscrollen umschalten (nicht beim Tippen in Feldern)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setFollow((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => (!onlyProblems || e.level === "warn" || e.level === "error") && (!q || e.text.toLowerCase().includes(q)));
  }, [entries, onlyProblems, query]);

  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [visible, follow]);

  const time = (ts: number) => new Date(ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const day = (ts: number) => new Date(ts).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });

  return (
    <div className="card animate-fade-up overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-mint/10 p-3 text-sm">
        <button
          type="button"
          onClick={() => setFollow((f) => !f)}
          className={`btn px-3 py-1.5 text-xs ${follow ? "bg-jade/20 text-mint" : "bg-amber-400/15 text-amber-300"}`}
          title="Taste s"
        >
          {follow ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {follow ? "Scrollt mit (s)" : "Angehalten (s)"}
        </button>
        <label className="flex items-center gap-1.5 text-xs text-mint/55">
          alle
          <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="input w-auto py-1 pl-2 pr-7 text-xs">
            {INTERVALS.map((s) => (
              <option key={s} value={s}>
                {s} s
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-mint/55">
          <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="accent-jade" />
          nur Warnungen/Fehler
        </label>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtern …"
          className="input w-40 flex-1 py-1 text-xs sm:max-w-60"
          spellCheck={false}
        />
        <button type="button" onClick={() => setEntries([])} className="btn px-2 py-1.5 text-xs text-mint/45 hover:text-mint" title="Anzeige leeren (Server-Log bleibt)">
          <Trash2 className="h-3.5 w-3.5" /> Leeren
        </button>
        <span className={`ml-auto flex items-center gap-1.5 text-xs ${status === "error" ? "text-danger" : "text-mint/40"}`}>
          <span className={`h-2 w-2 rounded-full ${status === "error" ? "bg-danger" : "bg-jade"} ${status === "ok" ? "animate-pulse" : ""}`} />
          {status === "error" ? "Server nicht erreichbar" : lastPoll ? `${visible.length} Zeilen · ${time(lastPoll)}` : "lädt …"}
        </span>
      </div>
      <div ref={box} className="h-[65vh] overflow-auto bg-ink-900/70 p-3 font-mono text-xs leading-relaxed">
        {visible.length === 0 && <p className="text-mint/35">{status === "loading" ? "Lade …" : "Keine Einträge."}</p>}
        {visible.map((e) => (
          <div key={e.seq} className={`flex gap-3 whitespace-pre-wrap break-all ${LEVEL_STYLE[e.level]}`}>
            <span className="shrink-0 text-mint/30" title={day(e.ts)}>
              {time(e.ts)}
            </span>
            <span className="min-w-0">{e.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
