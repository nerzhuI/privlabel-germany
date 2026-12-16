import { ArrowRight, Home, Mail, Package, Radar, Ruler, ShieldCheck, Weight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { delay } from "@/components/ui";
import { KIND_LABEL, formatPrice, type Product, type ProductKind } from "@/lib/products";
import { SectionHead } from "./HowItWorks";

const KIND_ICON: Record<ProductKind, LucideIcon> = { PARCEL: Package, LETTER: Mail };
const KIND_TEXT: Record<ProductKind, string> = {
  PARCEL: "Original-DHL-Label. Pakete mit Sendungsverfolgung und Haftung bis 500 €, Päckchen günstiger ohne.",
  LETTER: "Briefe mit Basis-Sendungsverfolgung, Warensendung ohne. Keine Haftung.",
};

/** products = nur die gerade bestellbaren (im Admin abgeschaltete fehlen). */
export function ProductShowcase({ products }: { products: Product[] }) {
  const groups = (["PARCEL", "LETTER"] as ProductKind[]).filter((k) => products.some((p) => p.kind === k));
  if (groups.length === 0) return null;

  return (
    <section id="produkte" className="scroll-mt-28 py-16">
      <SectionHead kicker="Produkte" title="Für jede Sendung das Passende" text="Alle Preise inklusive Label zum Ausdrucken. Versand innerhalb Deutschlands." />

      <div className="mt-12 space-y-12">
        {groups.map((kind) => {
          const Icon = KIND_ICON[kind];
          const items = products.filter((p) => p.kind === kind);
          return (
            <div key={kind}>
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest/40 text-mint">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-semibold text-mint">{KIND_LABEL[kind]}</h3>
                  <p className="text-xs text-mint/45">{KIND_TEXT[kind]}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((p, i) => (
                  <article
                    key={p.code}
                    className="card group relative flex animate-fade-up flex-col overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:border-jade/50 hover:shadow-[0_20px_60px_-25px_rgba(64,138,113,0.8)]"
                    style={delay(i * 60)}
                  >
                    {/* Lichtkante oben beim Hover */}
                    <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint/70 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />
                    <div className="flex items-start justify-between">
                      <span className="text-2xl font-semibold tracking-tight text-mint">{p.short}</span>
                      <Icon className="h-5 w-5 text-jade transition duration-300 group-hover:scale-110" strokeWidth={1.6} />
                    </div>
                    <p className="mt-1 text-sm text-mint/55">{p.name}</p>

                    <dl className="mt-5 grid grid-cols-1 gap-2 text-xs">
                      <Spec icon={Ruler} label="Maße" value={p.dimensions} />
                      <Spec icon={Weight} label="Gewicht" value={p.weightLabel} />
                      <Spec icon={Radar} label="Tracking" value={p.tracking ? "ja" : "nein"} muted={!p.tracking} />
                      {kind === "PARCEL" && <Spec icon={ShieldCheck} label="Haftung" value={p.liability ?? "keine"} muted={!p.liability} />}
                      {kind === "LETTER" && <Spec icon={Home} label="Packstation" value={p.packstation ? "ja" : "nein"} muted={!p.packstation} />}
                    </dl>

                    <div className="mt-auto pt-5">
                      <p className="text-3xl font-semibold tracking-tight text-mint">{formatPrice(p.priceCents)}</p>
                      <Link href={`/bestellen?p=${p.code}`} className="btn-secondary group/btn mt-4 w-full py-2.5">
                        Auswählen
                        <ArrowRight className="h-4 w-4 transition duration-300 group-hover/btn:translate-x-1" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Spec({ icon: Icon, label, value, muted }: { icon: LucideIcon; label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-ink-900/60 px-3 py-2">
      <dt className="flex items-center gap-1.5 text-mint/40">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </dt>
      <dd className={`text-right font-medium ${muted ? "text-mint/35" : "text-mint/80"}`}>{value}</dd>
    </div>
  );
}
