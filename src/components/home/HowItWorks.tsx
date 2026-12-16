import { CreditCard, PackageSearch, Printer } from "lucide-react";
import { delay } from "@/components/ui";

const STEPS = [
  {
    icon: PackageSearch,
    title: "Produkt wählen",
    text: "Paket, Päckchen oder Brief in der passenden Größe. Empfänger eintragen, fertig.",
  },
  {
    icon: CreditCard,
    title: "Bezahlen",
    text: "Ohne Kundenkonto. Eine E-Mail ist optional, alles Wichtige steht auf deiner Bestellseite.",
  },
  {
    icon: Printer,
    title: "Drucken & abgeben",
    text: "Original-Label von DHL bzw. Marke der Deutschen Post ausdrucken, aufkleben, abgeben.",
  },
];

export function HowItWorks() {
  return (
    <section id="ablauf" className="scroll-mt-28 py-16">
      <SectionHead kicker="So funktioniert's" title="In drei Schritten verschickt" />
      <ol className="relative mt-10 grid gap-5 md:grid-cols-3">
        {/* Verbindungslinie zwischen den Schritten */}
        <span className="pointer-events-none absolute left-[16.6%] right-[16.6%] top-11 hidden h-px bg-gradient-to-r from-jade/0 via-jade/40 to-jade/0 md:block" />
        {STEPS.map((s, i) => (
          <li key={s.title} className="card group relative animate-fade-up p-6 text-center transition duration-300 hover:-translate-y-1 hover:border-mint/20" style={delay(i * 90)}>
            <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-jade to-forest text-mint shadow-[0_12px_40px_-12px_rgba(64,138,113,0.9)] transition duration-500 group-hover:rotate-[-6deg] group-hover:scale-105">
              <s.icon className="h-7 w-7" strokeWidth={1.75} />
              <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-mint text-xs font-bold text-ink">{i + 1}</span>
            </span>
            <h3 className="mt-5 text-lg font-semibold tracking-tight text-mint">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-mint/55">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SectionHead({ kicker, title, text, as: Tag = "h2" }: { kicker: string; title: string; text?: string; as?: "h1" | "h2" }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="label text-jade">{kicker}</p>
      <Tag className="text-gradient mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</Tag>
      {text && <p className="mt-3 text-mint/55">{text}</p>}
    </div>
  );
}
