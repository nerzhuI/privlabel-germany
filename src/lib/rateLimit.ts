import { headers } from "next/headers";

// Einfache Begrenzung im Arbeitsspeicher (reicht für eine einzelne Server-Instanz).
// Bei mehreren Instanzen oder Neustarts beginnt die Zählung von vorn.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function sweep(now: number) {
  if (buckets.size < 10_000) return;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

/** Zählt einen Versuch. ok=false, wenn das Limit im Zeitfenster überschritten ist. */
export function hit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  sweep(now);
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  return { ok: b.count <= limit, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}

/** Zähler zurücksetzen, z. B. nach erfolgreichem Login. */
export function reset(key: string) {
  buckets.delete(key);
}

/**
 * IP des Aufrufers. Hinter einem Reverse-Proxy (nginx, Caddy …) steht sie in X-Forwarded-For / X-Real-IP.
 * Ohne Proxy kann ein Angreifer diese Header fälschen – deshalb zählt der Login zusätzlich pro Benutzername.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
