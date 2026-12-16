import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/adminAuth";

// Next.js 16: "Proxy" (früher Middleware). Erste Schranke vor dem Admin-Bereich: prüft nur die Cookie-Signatur.
// Die eigentliche Prüfung gegen die Datenbank macht jede Admin-Seite/-Aktion/-API selbst (lib/adminSession.ts).
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  const ok = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) return new NextResponse("Nicht angemeldet", { status: 401 });
  return NextResponse.redirect(new URL("/admin/login", req.url));
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
