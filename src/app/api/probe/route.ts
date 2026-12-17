import { PROBE_HEADER, isProbeCategory } from "@/lib/security";
import { recordProbe } from "@/lib/traffic";

export const dynamic = "force-dynamic";

// Ziel der internen Umleitung aus src/proxy.ts für erkannte Scanner-Anfragen: zählen, protokollieren, 404.
// Direkte Aufrufe von außen (ohne internen Header) zählen nicht.
function handle(req: Request) {
  const h = req.headers;
  const c = h.get(`${PROBE_HEADER}-c`) ?? "";
  const internal = !!process.env.ADMIN_SESSION_SECRET && h.get(PROBE_HEADER) === process.env.ADMIN_SESSION_SECRET;
  if (internal && isProbeCategory(c)) {
    let sample = "";
    try {
      sample = decodeURIComponent(h.get(`${PROBE_HEADER}-p`) ?? "");
    } catch {}
    recordProbe(c, `${req.method} ${sample.slice(0, 160)}`);
  }
  return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
export const PATCH = handle;
export const HEAD = handle;
export const OPTIONS = handle;
