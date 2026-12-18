// Anonyme Besucherstatistik. Gezählt wird nur, WELCHE öffentliche Seite aufgerufen wurde und von welcher
// Domain der Besucher kam. Nicht gespeichert und nicht verarbeitet: IP-Adresse, User-Agent, Cookies, Kennungen,
// vollständige Herkunfts-Links. Deshalb lässt sich nicht sagen, ob 50 Aufrufe von 50 Leuten oder von einer Person kamen.
//
// Live-Werte (letzte Stunde, Sekundengenau) liegen nur im Arbeitsspeicher. Stundensummen werden jede Minute in die
// Tabelle TrafficHour geschrieben und bleiben damit über Neustarts erhalten.
import { auditThrottled } from "./audit";
import { db } from "./db";
import { PROBE_LABEL, type ProbeCategory, securityLog } from "./security";

/** Nur diese Seiten werden gezählt. Bestellseiten, Support-Tickets und Admin nie (geheime Links im Pfad). */
export const TRACKED_PATHS = ["/", "/bestellen", "/faq", "/support"] as const;
export const PATH_LABEL: Record<string, string> = { "/": "Startseite", "/bestellen": "Bestellen", "/faq": "FAQ", "/support": "Support" };

const LIVE_SECONDS = 3600;
const FEED_SIZE = 40;
const MAX_HITS_PER_SECOND = 50; // Schutz gegen künstliches Aufblähen
const MAX_REF_KEYS = 300; // verschiedene Herkunfts-Domains pro Flush, Rest landet unter "andere"

export type ProbeItem = { id: number; ts: number; category: ProbeCategory; sample: string };
export type FeedItem = { id: number; ts: number; path: string; ref: string | null };

type State = {
  seconds: Map<number, number>; // Unix-Sekunde → Aufrufe
  feed: FeedItem[];
  feedSeq: number;
  probes: ProbeItem[];
  pending: Map<string, number>; // "kind|key|hourMs" → noch nicht gespeicherte Aufrufe
  timer?: NodeJS.Timeout;
  flushing?: Promise<void>;
  probeHour?: number;
  probeCount?: number;
};

const g = globalThis as unknown as { __traffic?: State };
const state: State = (g.__traffic ??= { seconds: new Map(), feed: [], feedSeq: 0, probes: [], pending: new Map() });

export function isTrackedPath(p: string): boolean {
  return (TRACKED_PATHS as readonly string[]).includes(p);
}

/** Herkunft auf die reine Domain kürzen (ohne Pfad, Query, www.). Eigene Seite und Unsinn → null. */
export function refDomain(raw: unknown, ownHost: string | null): string | null {
  if (typeof raw !== "string" || !raw || raw.length > 2000) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || host.length > 80 || !/^[a-z0-9.-]+$/.test(host)) return null;
    if (ownHost && host === ownHost.toLowerCase().replace(/^www\./, "")) return null;
    return host;
  } catch {
    return null;
  }
}

function hourStart(ms: number) {
  return ms - (ms % 3_600_000);
}

function ensureTimer() {
  if (state.timer) return;
  state.timer = setInterval(() => void flushTraffic(), 60_000);
  state.timer.unref?.();
}

/** Einen Seitenaufruf zählen. Gibt false zurück, wenn er verworfen wurde. */
export function recordHit(path: string, ref: string | null, now = Date.now()): boolean {
  if (!isTrackedPath(path)) return false;
  const sec = Math.floor(now / 1000);
  const n = state.seconds.get(sec) ?? 0;
  if (n >= MAX_HITS_PER_SECOND) return false;
  state.seconds.set(sec, n + 1);
  // Alte Sekunden wegräumen
  if (state.seconds.size > LIVE_SECONDS + 60)
    for (const k of state.seconds.keys()) if (k < sec - LIVE_SECONDS) state.seconds.delete(k);

  state.feed.push({ id: (state.feedSeq = (state.feedSeq ?? 0) + 1), ts: now, path, ref });
  if (state.feed.length > FEED_SIZE) state.feed.splice(0, state.feed.length - FEED_SIZE);

  const h = hourStart(now);
  const add = (kind: string, key: string) => state.pending.set(`${kind}|${key}|${h}`, (state.pending.get(`${kind}|${key}|${h}`) ?? 0) + 1);
  add("page", path);
  if (ref) {
    const refKeys = [...state.pending.keys()].filter((k) => k.startsWith("ref|")).length;
    add("ref", refKeys >= MAX_REF_KEYS && !state.pending.has(`ref|${ref}|${h}`) ? "andere" : ref);
  }
  ensureTimer();
  return true;
}

/**
 * Angriffsversuch zählen (Kategorie, Stunde) und ins Log schreiben. sample = angefragter Pfad o. Ä., nie eine IP.
 */
export function recordProbe(category: ProbeCategory, sample: string, now = Date.now()) {
  state.probes ??= [];
  state.probes.push({ id: (state.feedSeq = (state.feedSeq ?? 0) + 1), ts: now, category, sample });
  if (state.probes.length > 30) state.probes.splice(0, state.probes.length - 30);
  const key = `probe|${category}|${hourStart(now)}`;
  state.pending.set(key, (state.pending.get(key) ?? 0) + 1);
  ensureTimer();
  securityLog(`${PROBE_LABEL[category]}: ${sample}`);

  // Per E-Mail melden (höchstens einmal pro Stunde): gefälschte Webhooks und auffällige Wellen
  if (category === "webhook") auditThrottled(`webhook:${sample}`, "SECURITY", null, `Webhook mit falscher Signatur: ${sample}`);
  const hour = hourStart(now);
  if (state.probeHour !== hour) Object.assign(state, { probeHour: hour, probeCount: 0 });
  state.probeCount = (state.probeCount ?? 0) + 1;
  if (state.probeCount === PROBE_ALERT_PER_HOUR) {
    auditThrottled("probe-wave", "SECURITY", null, `Mehr als ${PROBE_ALERT_PER_HOUR} Angriffsversuche in dieser Stunde (Scanner-Welle). Details unter Traffic.`);
  }
}

const PROBE_ALERT_PER_HOUR = 300;

/** Ausstehende Stundensummen in die Datenbank schreiben. */
export async function flushTraffic(): Promise<void> {
  if (state.flushing) return state.flushing;
  if (state.pending.size === 0) return;
  const batch = state.pending;
  state.pending = new Map();
  state.flushing = (async () => {
    try {
      for (const [k, count] of batch) {
        const [kind, key, h] = k.split("|");
        const hour = new Date(Number(h));
        await db.trafficHour.upsert({
          where: { kind_key_hour: { kind, key, hour } },
          create: { kind, key, hour, count },
          update: { count: { increment: count } },
        });
      }
    } catch (err) {
      // Nicht verlieren: zurück in die Warteschlange
      for (const [k, c] of batch) state.pending.set(k, (state.pending.get(k) ?? 0) + c);
      console.error("[traffic] Speichern fehlgeschlagen:", err instanceof Error ? err.message : err);
    } finally {
      state.flushing = undefined;
    }
  })();
  return state.flushing;
}

/** Beim Herunterfahren (docker compose up/stop) noch ausstehende Zählungen speichern. */
export function flushTrafficOnExit() {
  for (const sig of ["SIGTERM", "SIGINT"] as const)
    process.once(sig, () => {
      setTimeout(() => process.exit(0), 3000).unref();
      flushTraffic().finally(() => process.exit(0));
    });
}

export type Bucket = { t: number; n: number };

/** Live-Reihe: `count` Buckets à `size` Sekunden, die letzte endet jetzt. */
function liveSeries(size: number, count: number, now: number): Bucket[] {
  const nowSec = Math.floor(now / 1000);
  const end = nowSec - (nowSec % size) + size; // exklusiv
  const out: Bucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const from = end - (i + 1) * size;
    let n = 0;
    for (let s = from; s < from + size; s++) n += state.seconds.get(s) ?? 0;
    out.push({ t: from * 1000, n });
  }
  return out;
}

function sumSeconds(fromSec: number, nowSec: number) {
  let n = 0;
  for (const [s, c] of state.seconds) if (s > fromSec && s <= nowSec) n += c;
  return n;
}

const TZ = "Europe/Berlin";
const dayKey = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: TZ }); // YYYY-MM-DD

type History = {
  hours: Bucket[];
  days: { day: string; n: number }[];
  topPages: { key: string; n: number }[];
  topRefs: { key: string; n: number }[];
  topProbes: { key: string; n: number }[];
  probes24h: number;
  todayViews: number;
  todayOrderPageViews: number;
  orders: { day: string; created: number; paid: number; revenueCents: number }[];
};

let historyCache: { at: number; data: History } | null = null;

/** Verlauf aus der Datenbank (24 h stündlich, 30 Tage täglich), kurz zwischengespeichert. */
async function history(now: number): Promise<History> {
  if (historyCache && now - historyCache.at < 15_000) return historyCache.data;
  const since30 = new Date(now - 31 * 86_400_000);
  const [rows, orders] = await Promise.all([
    db.trafficHour.findMany({ where: { hour: { gte: since30 } } }),
    db.order.findMany({ where: { createdAt: { gte: since30 } }, select: { createdAt: true, status: true, priceCents: true } }),
  ]);

  // Noch nicht gespeicherte Aufrufe dazurechnen
  const all = rows.map((r) => ({ kind: r.kind, key: r.key, hour: r.hour.getTime(), count: r.count }));
  for (const [k, count] of state.pending) {
    const [kind, key, h] = k.split("|");
    all.push({ kind, key, hour: Number(h), count });
  }
  const pages = all.filter((r) => r.kind === "page");

  const h0 = hourStart(now);
  const hours: Bucket[] = [];
  for (let i = 23; i >= 0; i--) {
    const t = h0 - i * 3_600_000;
    hours.push({ t, n: pages.filter((r) => r.hour === t).reduce((a, r) => a + r.count, 0) });
  }

  const dayMap = new Map<string, number>();
  for (let i = 29; i >= 0; i--) dayMap.set(dayKey(now - i * 86_400_000), 0);
  for (const r of pages) {
    const d = dayKey(r.hour);
    if (dayMap.has(d)) dayMap.set(d, dayMap.get(d)! + r.count);
  }

  const since24 = now - 24 * 3_600_000;
  const top = (kind: string, limit = 8) => {
    const m = new Map<string, number>();
    for (const r of all) if (r.kind === kind && r.hour >= hourStart(since24)) m.set(r.key, (m.get(r.key) ?? 0) + r.count);
    return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n).slice(0, limit);
  };

  const today = dayKey(now);
  const todayPages = pages.filter((r) => dayKey(r.hour) === today);

  const orderMap = new Map<string, { created: number; paid: number; revenueCents: number }>();
  for (const d of dayMap.keys()) orderMap.set(d, { created: 0, paid: 0, revenueCents: 0 });
  for (const o of orders) {
    const e = orderMap.get(dayKey(o.createdAt.getTime()));
    if (!e) continue;
    e.created++;
    if (o.status === "PAID" || o.status === "FULFILLED") {
      e.paid++;
      e.revenueCents += o.priceCents;
    }
  }

  const data: History = {
    hours,
    days: [...dayMap].map(([day, n]) => ({ day, n })),
    topPages: top("page"),
    topRefs: top("ref"),
    topProbes: top("probe", 20),
    probes24h: top("probe", 20).reduce((a, p) => a + p.n, 0),
    todayViews: todayPages.reduce((a, r) => a + r.count, 0),
    todayOrderPageViews: todayPages.filter((r) => r.key === "/bestellen").reduce((a, r) => a + r.count, 0),
    orders: [...orderMap].map(([day, v]) => ({ day, ...v })),
  };
  historyCache = { at: now, data };
  return data;
}

/** Alles für die Admin-Seite „Traffic“. */
export async function trafficSnapshot(now = Date.now()) {
  const nowSec = Math.floor(now / 1000);
  return {
    now,
    live: liveSeries(5, 60, now), // letzte 5 Minuten in 5-Sekunden-Schritten
    minutes: liveSeries(60, 60, now), // letzte Stunde in Minuten
    last60s: sumSeconds(nowSec - 60, nowSec),
    last5m: sumSeconds(nowSec - 300, nowSec),
    last60m: sumSeconds(nowSec - 3600, nowSec),
    feed: [...state.feed].reverse(),
    probeFeed: [...(state.probes ?? [])].reverse(),
    ...(await history(now)),
  };
}

export type TrafficSnapshot = Awaited<ReturnType<typeof trafficSnapshot>>;
