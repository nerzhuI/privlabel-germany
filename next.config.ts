import type { NextConfig } from "next";

// Sicherheits-Header für alle Seiten
const securityHeaders = [
  // Nicht in fremde Seiten einbetten lassen (Clickjacking, z. B. auf "Bestellung löschen" oder den Admin)
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Bestell- und Support-Links enthalten den geheimen Token: beim Klick auf DHL-Tracking oder PayPal nichts mitschicken
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HTTPS erzwingen, nur im Produktionsbetrieb (lokal läuft http)
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

// Seiten mit Kunden- oder Betreiberdaten nie in Suchmaschinen
const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Für das Docker-Image: eigenständiger Server mit nur den nötigen Dateien (.next/standalone)
  output: "standalone",
  // pdfjs lädt seinen Worker dynamisch nach; das erkennt die Dateiverfolgung nicht von selbst
  outputFileTracingIncludes: {
    "/**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  // Eigener Build-Ordner per Umgebungsvariable, damit ein Test-Build den laufenden Dev-Server (.next) nicht stört
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // pdfjs (Text aus dem DHL-Sammel-PDF lesen) nicht bündeln, sonst findet es seinen Worker nicht
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    // Label-Upload im Admin (Einzel-Label bis 10 MB, Sammel-PDF bis 30 MB) läuft über eine Server Action
    serverActions: { bodySizeLimit: "30mb" },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/order/:path*", headers: noIndex },
      { source: "/support/:path+", headers: noIndex },
      { source: "/checkout/:path*", headers: noIndex },
      { source: "/admin/:path*", headers: noIndex },
      { source: "/admin", headers: noIndex },
    ];
  },
};

export default nextConfig;
