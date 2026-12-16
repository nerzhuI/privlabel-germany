import { ADMIN_COOKIE, verifySessionToken } from "@/lib/adminAuth";
import { recordHit, refDomain } from "@/lib/traffic";

export const dynamic = "force-dynamic";

// Anonymer Seitenaufruf (src/components/TrafficBeacon.tsx). Gelesen werden nur Pfad und Herkunfts-Domain aus dem Body.
// Keine IP, kein User-Agent, kein Cookie wird gespeichert oder ausgewertet (außer: angemeldete Admins zählen nicht mit).
export async function POST(req: Request) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  // Nur Aufrufe von unserer eigenen Seite
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;

  const cookie = req.headers.get("cookie") ?? "";
  const adminToken = cookie.match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([^;]+)`))?.[1];
  if (adminToken && (await verifySessionToken(decodeURIComponent(adminToken)).catch(() => false))) return done;

  let body: { p?: unknown; r?: unknown };
  try {
    const text = await req.text();
    if (text.length > 3000) return done;
    body = JSON.parse(text);
  } catch {
    return done;
  }
  if (typeof body.p !== "string") return done;
  const host = req.headers.get("host")?.split(":")[0] ?? null;
  recordHit(body.p, refDomain(body.r, host));
  return done;
}
