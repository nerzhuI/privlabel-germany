import { existsSync } from "node:fs";
import path from "node:path";
import { Check, Copy, Download, FileText, ImageOff, Mail, Radar, type LucideIcon } from "lucide-react";
import { delay } from "@/components/ui";
import { SectionHead } from "./HowItWorks";

/**
 * Vorschau "Das bekommst du".
 * Echte Beispielbilder bitte aus der Sandbox erzeugen und ablegen unter
 *   public/previews/paket.png         (DHL-Label aus der Parcel DE Shipping Sandbox)
 *   public/previews/brief.png         (Muster-Briefmarke der Deutschen Post)
 * Echte Labels nur mit unkenntlich gemachten Daten ablegen (Adressen, Nummern, Barcodes, Sicherheitscodes).
 * Solange sie fehlen, zeigen wir einen neutralen Platzhalter. Wir zeichnen bewusst
 * kein eigenes DHL-Label nach.
 */
function previewImage(name: string): string | null {
  return existsSync(path.join(process.cwd(), "public", "previews", `${name}.png`)) ? `/previews/${name}.png` : null;
}

type Item = {
  badge: string;
  title: string;
  text: string;
  image: string | null;
  icon: LucideIcon;
  points: string[];
};

export function ResultPreview() {
  const items: Item[] = [
    {
      badge: "Paket",
      title: "Original-DHL-Label",
      text: "Das PDF kommt direkt von DHL. Auf A4 drucken, ausschneiden, aufkleben.",
      image: previewImage("paket"),
      icon: FileText,
      points: ["Leitcode & Identcode von DHL", "Echte, bezahlte Sendungsnummer", "Unsere Firma oder dein Absender"],
    },
    {
      badge: "Brief",
      title: "Briefmarke zum Ausdrucken",
      text: "Die Briefmarke als PDF zum Ausdrucken. Oben rechts auf den Umschlag kleben, fertig.",
      image: previewImage("brief"),
      icon: Mail,
      points: ["Standard- bis Maxibrief und Warensendung", "Briefe mit Basis-Sendungsverfolgung", "Unsere Firma oder dein Absender"],
    },
  ];

  return (
    <section id="ergebnis" className="scroll-mt-28 py-16">
      <SectionHead kicker="Das bekommst du" title="Echte Labels, keine Kopien" text="Jedes Label kaufen wir für dich direkt bei DHL bzw. der Deutschen Post. Nach dem Bezahlen liegt alles auf deiner Bestellseite." />

      <div className="mt-12 grid gap-5 md:grid-cols-2 max-w-4xl mx-auto">
        {items.map((it, i) => (
          <article key={it.title} className="card group flex animate-fade-up flex-col p-5 transition duration-300 hover:-translate-y-1 hover:border-mint/20" style={delay(i * 90)}>
            <div className="flex items-center justify-between">
              <span className="chip">{it.badge}</span>
            </div>
            {/* Bildfläche: echtes Beispiel oder neutraler Platzhalter */}
            <div className="relative mt-4 grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl border border-mint/10 bg-ink-900/60">
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.image} alt={`Beispiel: ${it.title}`} className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-[1.03]" />
              ) : (
                <div className="flex flex-col items-center gap-3 text-center text-mint/35">
                  <span className="grid h-16 w-16 place-items-center rounded-2xl bg-forest/30 text-mint/70 transition duration-500 group-hover:scale-110">
                    <it.icon className="h-8 w-8" strokeWidth={1.4} />
                  </span>
                  <span className="flex items-center gap-1.5 text-xs">
                    <ImageOff className="h-3.5 w-3.5" />
                    Beispielbild folgt
                  </span>
                </div>
              )}
            </div>

            <h3 className="mt-5 text-lg font-semibold tracking-tight text-mint">{it.title}</h3>
            <p className="mt-1 text-sm text-mint/55">{it.text}</p>

            <ul className="mt-auto space-y-2 pt-5 text-sm">
              {it.points.map((pt) => (
                <li key={pt} className="flex items-center gap-2 text-mint/70">
                  <Check className="h-4 w-4 shrink-0 text-jade" strokeWidth={2.5} />
                  {pt}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      {/* Mini-Vorschau der Bestellseite */}
      <div className="card mx-auto mt-8 max-w-3xl animate-fade-up p-6 sm:p-8" style={delay(300)}>
        <div className="grid items-center gap-8 md:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="label text-jade">Deine Bestellseite</p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-mint">Alles an einem Ort</h3>
            <p className="mt-2 text-sm text-mint/55">
              Sendungsnummer zum Kopieren, Download, Tracking und direkter Draht zum Support. Ohne Konto, ohne Passwort.
            </p>
          </div>
          <div className="pointer-events-none select-none space-y-3 rounded-2xl border border-mint/10 bg-ink-900/70 p-4" aria-hidden>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-jade to-forest">
                <Check className="h-4 w-4 text-mint" strokeWidth={3} />
              </span>
              <span className="text-sm font-semibold text-mint">Alles bereit</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-ink-800 px-3 py-2">
              <span className="font-mono text-xs tracking-wider text-mint/70">BEISPIEL-0000 0000 00</span>
              <Copy className="h-3.5 w-3.5 text-mint/50" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <span className="flex items-center justify-center gap-1.5 rounded-lg bg-mint py-2 text-xs font-semibold text-ink">
                <Download className="h-3.5 w-3.5" /> Label
              </span>
              <span className="flex items-center justify-center gap-1.5 rounded-lg border border-mint/15 py-2 text-xs text-mint">
                <Radar className="h-3.5 w-3.5" /> Tracking
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
