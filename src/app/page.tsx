import { ArrowRight, BadgeCheck, CircleHelp, EyeOff, Radar, UserCheck } from "lucide-react";
import Link from "next/link";
import { HeroLogo } from "@/components/home/HeroLogo";
import { HowItWorks } from "@/components/home/HowItWorks";
import { ProductShowcase } from "@/components/home/ProductShowcase";
import { ResultPreview } from "@/components/home/ResultPreview";
import { MaintenanceNotice } from "@/components/MaintenanceNotice";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { delay } from "@/components/ui";
import { formatPrice } from "@/lib/products";
import { availableProducts, getShopSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: EyeOff, text: "Absender frei wählbar" },
  { icon: Radar, text: "Pakete mit Tracking" },
  { icon: UserCheck, text: "Von Hand geprüft" },
];

export default async function Home() {
  const [settings, products] = await Promise.all([getShopSettings(), availableProducts()]);
  const fromPrice = products.length ? formatPrice(Math.min(...products.map((x) => x.priceCents))) : null;
  const orderLabel = settings.maintenance || !fromPrice ? "Zur Bestellung" : null;

  return (
    <>
      <SiteHeader hideLogoWhileVisible="hero-logo" />

      <main className="mx-auto max-w-6xl px-5 pb-24">
        {settings.maintenance && (
          <div className="pt-8">
            <MaintenanceNotice message={settings.maintenanceMessage} />
          </div>
        )}
        <section className="grid items-center gap-10 pb-8 pt-12 sm:pt-20 lg:grid-cols-[1fr_22rem]">
          <HeroLogo />
          <div className="max-w-3xl">
            <span className="chip animate-fade-up">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-jade opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-jade" />
              </span>
              Versand innerhalb Deutschlands
            </span>
            <h1 className="text-gradient mt-6 animate-fade-up text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl" style={delay(80)}>
              Pakete verschicken.
              <br />
              Ohne deine Daten.
            </h1>
            {/* Abgrenzung: echte, bei DHL gekaufte Labels statt zusammengesetzter oder wiederverwendeter Tracking-IDs */}
            <div
              className="mt-6 flex max-w-xl animate-fade-up items-start gap-3 rounded-2xl border border-jade/40 bg-jade/10 px-4 py-3"
              style={delay(120)}
            >
              <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
              <p className="text-sm text-mint/80 sm:text-base">
                <strong className="font-semibold text-mint">100 % original, keine Fake-Trackingnummern.</strong> Jedes Label und jede
                Sendungsnummer kaufen wir direkt bei DHL bzw. der Deutschen Post. Nichts wird generiert, zusammengesetzt oder
                wiederverwendet: Deine Sendung ist vom ersten Scan an echt im DHL-System.
              </p>
            </div>
            <p className="mt-5 max-w-xl animate-fade-up text-base text-mint/60 sm:text-lg" style={delay(160)}>
              Du kaufst ein Original-Label von DHL für Paket, Päckchen oder Brief. Als Absender steht unsere
              Firma auf der Sendung, nicht du. Oder du gibst einen eigenen Absender an.
            </p>
            <div className="mt-8 flex animate-fade-up flex-wrap gap-3" style={delay(220)}>
              <Link href="/bestellen" className="btn-primary group">
                {orderLabel ?? `Jetzt bestellen · ab ${fromPrice}`}
                <ArrowRight className="h-4 w-4 transition duration-300 group-hover:translate-x-1" />
              </Link>
              <a href="#ablauf" className="btn-secondary">
                So funktioniert&apos;s
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-mint/70">
              {FEATURES.map(({ icon: Icon, text }, i) => (
                <li key={text} className="flex animate-fade-up items-center gap-2" style={delay(300 + i * 70)}>
                  <Icon className="h-4 w-4 text-jade" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <HowItWorks />
        <ProductShowcase products={products} />
        <ResultPreview />

        {/* Abschluss: klarer Übergang zum Bestellprozess */}
        <section className="py-16">
          <div className="card relative overflow-hidden p-8 text-center sm:p-12">
            <span className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[36rem] -translate-x-1/2 rounded-full bg-jade/25 blur-3xl" />
            <h2 className="text-gradient relative text-3xl font-semibold tracking-tight sm:text-4xl">Bereit zum Verschicken?</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-mint/55">
              In zwei Minuten bestellt. Nach dem Bezahlen erstellen wir dein Label und stellen es auf deiner Bestellseite bereit{fromPrice ? `, ab ${fromPrice}` : ""}.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/bestellen" className="btn-primary group px-6">
                Zur Bestellung
                <ArrowRight className="h-4 w-4 transition duration-300 group-hover:translate-x-1" />
              </Link>
              <Link href="/faq" className="btn-secondary">
                <CircleHelp className="h-4 w-4" />
                Häufige Fragen
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
