import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/adminAuth";
import { PROBE_HEADER, classifyProbe, probeSample } from "@/lib/security";

// Next.js 16: "Proxy" (früher Middleware). Erste Schranke vor dem Admin-Bereich: prüft nur die Cookie-Signatur.
// Die eigentliche Prüfung gegen die Datenbank macht jede Admin-Seite/-Aktion/-API selbst (lib/adminSession.ts).
// Zusätzlich: typische Scanner-Anfragen (.env, WordPress, ../, Next.js-Exploits) früh abfangen. Sie bekommen ein 404 und
// werden ohne IP gezählt (Weiterleitung intern an /api/probe, das im App-Server läuft und zählt).
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Nur über die interne Umleitung erreichbar (Kennzeichen-Header mit dem Server-Geheimnis), nicht direkt von außen
  if (pathname === "/api/probe") {
    const secret = process.env.ADMIN_SESSION_SECRET;
    return secret && req.headers.get(PROBE_HEADER) === secret ? NextResponse.next() : new NextResponse("Not found", { status: 404 });
  }

  const probe = classifyProbe(pathname, search, req.headers.get("next-action"));
  if (probe) {
    // Kategorie und Pfad per Header (die Route sieht bei Umleitungen die Original-URL)
    const headers = new Headers(req.headers);
    headers.set(PROBE_HEADER, process.env.ADMIN_SESSION_SECRET ?? "");
    headers.set(`${PROBE_HEADER}-c`, probe);
    headers.set(`${PROBE_HEADER}-p`, encodeURIComponent(probeSample(pathname, search)));
    return NextResponse.rewrite(new URL("/api/probe", req.url), { request: { headers } });
  }

  if (!pathname.startsWith("/admin") && !pathname.startsWith("/api/admin")) return NextResponse.next();
  if (pathname === "/admin/login") return NextResponse.next();

  const ok = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) return new NextResponse("Nicht angemeldet", { status: 401 });
  return NextResponse.redirect(new URL("/admin/login", req.url));
}

export const config = {
  // Alles außer fertigen Build-Dateien (Admin-Schutz und Scanner-Erkennung)
  matcher: ["/((?!_next/static|_next/image).*)"],
};
