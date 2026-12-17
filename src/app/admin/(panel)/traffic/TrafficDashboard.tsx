"use client";

import { ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatPrice } from "@/lib/products";
import { PROBE_LABEL } from "@/lib/security";
import type { Bucket, TrafficSnapshot } from "@/lib/traffic";

const PATH_LABEL: Record<string, string> = { "/": "Startseite", "/bestellen": "Bestellen", "/faq": "FAQ", "/support": "Support" };
const POLL_MS = 2000;

const hm = (t: number) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const hms = (t: number) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dm = (day: string) => {
  const [, m, d] = day.split("-");
  return `${d}.${m}.`;
};

type Bar = { label: string; value: number; tip: string };

/** Schlichtes Balkendiagramm als SVG. Der letzte Balken (laufender Zeitraum) ist heller. */
function BarChart({ bars, height = 160, liveLast = false, ticks = 6 }: { bars: Bar[]; height?: number; liveLast?: boolean; ticks?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.value));
  // "schöne" Obergrenze für die Achse
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const w = 1000;
  const gap = bars.length > 40 ? 2 : 6;
  const bw = w / bars.length - gap;
  const every = Math.max(1, Math.round(bars.length / ticks));
  const h = hover !== null ? bars[hover] : null;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute right-0 top-0 text-[10px] text-mint/30">{top}</div>
      <svg
        viewBox={`0 0 ${w} ${height}`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="Diagramm Seitenaufrufe"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={w} y1={height * f} y2={height * f} stroke="currentColor" className="text-mint/5" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {bars.map((b, i) => {
          const bh = b.value === 0 ? 0 : Math.max(2, (b.value / top) * (height - 4));
          const x = i * (w / bars.length) + gap / 2;
          const live = liveLast && i === bars.length - 1;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={0} width={bw + gap} height={height} fill="transparent" />
              <rect
                x={x}
                y={height - bh}
                width={bw}
                height={bh}
                rx={Math.min(3, bw / 3)}
                className={`transition-all duration-500 ${hover === i ? "fill-mint" : live ? "fill-jade/50" : "fill-jade"}`}
              />
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-mint/35">
        {bars.map((b, i) => (i % every === 0 || i === bars.length - 1 ? <span key={i}>{b.label}</span> : null)).filter(Boolean).slice(0, ticks + 1)}
      </div>
      {h && (
        <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg bg-ink-900/90 px-2.5 py-1 text-xs text-mint shadow-lg ring-1 ring-mint/10">
          {h.tip}: <strong>{h.value}</strong>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-mint/45">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-mint">{value}</p>
      {sub && <p className="text-xs text-mint/35">{sub}</p>}
    </div>
  );
}

function TopList({ title, items, label }: { title: string; items: { key: string; n: number }[]; label?: (k: string) => string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  return (
    <section className="card p-5">
      <h2 className="label mb-3">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-mint/35">Noch nichts.</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.key} className="relative overflow-hidden rounded-lg px-3 py-1.5 text-sm">
              <span className="absolute inset-y-0 left-0 bg-jade/15 transition-all duration-500" style={{ width: `${(i.n / max) * 100}%` }} />
              <span className="relative flex justify-between gap-3">
                <span className="truncate text-mint/80">{label ? label(i.key) : i.key}</span>
                <span className="tabular-nums text-mint/60">{i.n}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const toBars = (b: Bucket[], fmt: (t: number) => string, tip: (t: number) => string): Bar[] => b.map((x) => ({ label: fmt(x.t), value: x.n, tip: tip(x.t) }));

export function TrafficDashboard() {
  const [data, setData] = useState<TrafficSnapshot | null>(null);
  const [error, setError] = useState(false);
  const router = useRouter();

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/traffic", { cache: "no-store" });
      if (res.status === 401) return router.push("/admin/login");
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
      setError(false);
    } catch {
      setError(true);
    }
  }, [router]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (document.visibilityState === "visible") await poll();
      if (!stopped) timer = setTimeout(loop, POLL_MS);
    };
    loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [poll]);

  if (!data) return <p className="card p-6 text-sm text-mint/40">{error ? "Server nicht erreichbar." : "Lade …"}</p>;

  const today = data.orders[data.orders.length - 1];
  const conv = data.todayOrderPageViews ? Math.round((today.created / data.todayOrderPageViews) * 100) : null;
  const orders30 = data.orders.reduce((a, o) => ({ created: a.created + o.created, paid: a.paid + o.paid, rev: a.rev + o.revenueCents }), { created: 0, paid: 0, rev: 0 });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Letzte 60 Sekunden" value={data.last60s} sub={`${data.last5m} in 5 Min · ${data.last60m} in 60 Min`} />
        <Stat label="Aufrufe heute" value={data.todayViews} sub={`davon ${data.todayOrderPageViews}× Bestellen`} />
        <Stat label="Bestellungen heute" value={today.created} sub={`${today.paid} bezahlt · ${formatPrice(today.revenueCents)}`} />
        <Stat label="Bestellquote heute" value={conv === null ? "–" : `${conv} %`} sub="Bestellungen / Aufrufe von Bestellen" />
      </div>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className={`absolute inline-flex h-full w-full rounded-full ${error ? "bg-danger" : "animate-ping bg-jade/60"}`} />
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${error ? "bg-danger" : "bg-jade"}`} />
            </span>
            Live · letzte 5 Minuten
          </h2>
          <span className={`text-xs ${error ? "text-danger" : "text-mint/35"}`}>
            {error ? "Server nicht erreichbar" : `5-Sekunden-Schritte · Stand ${hms(data.now)}`}
          </span>
        </div>
        <BarChart bars={toBars(data.live, hms, (t) => `${hms(t)}`)} liveLast height={140} ticks={5} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="label mb-3">Letzte Stunde · pro Minute</h2>
          <BarChart bars={toBars(data.minutes, hm, hm)} liveLast height={140} />
        </section>
        <section className="card p-5">
          <h2 className="label mb-3">Gerade eben</h2>
          {data.feed.length === 0 ? (
            <p className="text-sm text-mint/35">Seit dem Serverstart noch keine Aufrufe.</p>
          ) : (
            <ul className="max-h-[172px] space-y-1 overflow-auto pr-1 text-xs">
              {data.feed.map((f) => (
                <li key={f.id} className="flex animate-fade-in justify-between gap-2">
                  <span className="text-mint/75">
                    {PATH_LABEL[f.path] ?? f.path}
                    {f.ref && <span className="text-mint/35"> · von {f.ref}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-mint/35">{hms(f.ts)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card p-5">
        <h2 className="label mb-3">Letzte 24 Stunden · pro Stunde</h2>
        <BarChart bars={toBars(data.hours, (t) => `${new Date(t).getHours()} Uhr`, (t) => `${hm(t)}–${hm(t + 3_600_000)}`)} liveLast />
      </section>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label">Letzte 30 Tage · pro Tag</h2>
          <span className="text-xs text-mint/35">
            {orders30.created} Bestellungen · {orders30.paid} bezahlt · {formatPrice(orders30.rev)}
          </span>
        </div>
        <BarChart bars={data.days.map((d) => ({ label: dm(d.day), value: d.n, tip: dm(d.day) }))} liveLast ticks={7} />
      </section>

      <section className={`card p-5 ${data.probes24h > 0 ? "border-amber-400/25" : ""}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-300" /> Angriffsversuche · 24 Stunden
          </h2>
          <span className="text-xs text-mint/35">
            {data.probes24h} abgewehrt · ohne IP gezählt · Details im Log unter „[security]“
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {data.topProbes.length === 0 ? (
            <p className="text-sm text-mint/35">Keine.</p>
          ) : (
            <ul className="space-y-1.5">
              {data.topProbes.map((i) => (
                <li key={i.key} className="relative overflow-hidden rounded-lg px-3 py-1.5 text-sm">
                  <span className="absolute inset-y-0 left-0 bg-amber-400/15 transition-all duration-500" style={{ width: `${(i.n / Math.max(1, data.topProbes[0].n)) * 100}%` }} />
                  <span className="relative flex justify-between gap-3">
                    <span className="truncate text-mint/80">{PROBE_LABEL[i.key as keyof typeof PROBE_LABEL] ?? i.key}</span>
                    <span className="tabular-nums text-mint/60">{i.n}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div>
            <p className="mb-1.5 text-xs text-mint/40">Zuletzt (seit Serverstart)</p>
            {data.probeFeed.length === 0 ? (
              <p className="text-sm text-mint/35">Noch nichts.</p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-auto pr-1 font-mono text-[11px]">
                {data.probeFeed.map((p) => (
                  <li key={p.id} className="flex animate-fade-in gap-2">
                    <span className="shrink-0 tabular-nums text-mint/35">{hms(p.ts)}</span>
                    <span className="shrink-0 text-amber-300/80">{p.category}</span>
                    <span className="min-w-0 break-all text-mint/60">{p.sample}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <TopList title="Seiten · 24 Stunden" items={data.topPages} label={(k) => PATH_LABEL[k] ?? k} />
        <TopList title="Herkunft · 24 Stunden" items={data.topRefs} />
      </div>
    </div>
  );
}
