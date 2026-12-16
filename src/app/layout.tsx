import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "lenis/dist/lenis.css";
import "./globals.css";
import { SmoothScroll } from "@/components/SmoothScroll";
import { TrafficBeacon } from "@/components/TrafficBeacon";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Terminal-Schrift für den Markennamen. Liegt als Datei im Projekt (src/fonts, Lizenz: SIL OFL 1.1,
// Quelle: Fontsource) und wird von unserem eigenen Server ausgeliefert, nicht von Google.
const brandFont = localFont({
  src: "../fonts/VT323-Regular.woff2",
  variable: "--font-brand",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Privlabel Germany",
  description: "Sendungsnummer mit Tracking kaufen",
};

export const viewport: Viewport = { themeColor: "#091413", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} ${brandFont.variable} bg-glow relative isolate overflow-x-hidden`}>
        <SmoothScroll />
        <TrafficBeacon />
        {children}
      </body>
    </html>
  );
}
