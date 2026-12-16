import { LifeBuoy, Plus } from "lucide-react";
import Link from "next/link";
import { delay } from "@/components/ui";
import { TRANSPARENCY_URL } from "@/lib/site";
import { SectionHead } from "./HowItWorks";

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Wer steht als Absender auf der Sendung?",
    a: "Das entscheidest du beim Bestellen. Standard ist unsere Firma: Dann tauchen deine Daten auf dem Label nicht auf und gehen nicht an DHL. Kann eine Sendung nicht zugestellt werden, geht sie an uns zurück und wir melden uns über deine Bestellseite. Du kannst aber auch einen eigenen Absender angeben, dann wird er auf das Label gedruckt und Rückläufer gehen an diese Adresse.",
  },
  {
    q: "Sind die Labels echt?",
    a: "Ja. Jedes Paketlabel kaufen wir nach deiner Zahlung direkt bei DHL, jede Briefmarke ebenfalls über die DHL Online Frankierung. Du bekommst das Original-Label auf deiner Bestellseite, bei Paketen mit echter Sendungsnummer.",
  },
  {
    q: "Wo gebe ich mein Paket ab?",
    a: "Mit ausgedrucktem Label an jeder Packstation, in jeder Postfiliale und in jedem DHL-Paketshop. Briefe und Warensendungen wirfst du in einen Briefkasten.",
  },
  {
    q: "Welche Maße und Gewichte gelten?",
    a: "Die Grenzen stehen bei jedem Produkt. Es gelten die Vorgaben von DHL bzw. der Deutschen Post. Ist eine Sendung zu groß oder zu schwer, kann sie zurückgeschickt oder nachberechnet werden. Wähl im Zweifel die nächste Größe.",
  },
  {
    q: "Wie verfolge ich meine Sendung?",
    a: "Bei Paketen findest du auf deiner Bestellseite die Sendungsnummer und einen Link zur offiziellen Sendungsverfolgung. Die Nummer funktioniert auch direkt auf dhl.de. Päckchen S und M haben bei DHL keine Sendungsverfolgung und keine Haftung.",
  },
  {
    q: "Kann ich stornieren?",
    a: "Schreib uns über die Hilfe auf deiner Bestellseite, solange die Sendung noch nicht abgegeben ist. Paketlabels lassen sich bei DHL nur bis zum Tagesabschluss stornieren. Bei Briefmarken prüfen wir eine Erstattung im Einzelfall.",
  },
  {
    q: "Welche Daten speichert ihr?",
    a: (
      <>
        Bestellung, Empfängeradresse, Sendungsnummer, Zahlungsreferenz und, falls angegeben, deine E-Mail. Die
        Empfängeradresse geht an DHL, weil sie für die Zustellung nötig ist. Kein Kundenkonto, kein Tracking, keine
        Cookies. Was genau gespeichert wird und wohin es geht, kannst du im{" "}
        <a href={TRANSPARENCY_URL} target="_blank" rel="noopener noreferrer" className="text-jade hover:underline">
          öffentlichen Quellcode nachlesen
        </a>
        .
      </>
    ),
  },
  {
    q: "Kann ich meine Daten löschen?",
    a: "Ja, jederzeit selbst: Auf deiner Bestellseite ganz unten unter „Bestellung und Daten löschen“. Wir entfernen dann alles zu dieser Bestellung, auch Label und Support-Verlauf. Ist dein Label noch nicht fertig, musst du das zusätzlich mit „delete“ bestätigen, denn danach können wir eine Zahlung keiner Bestellung mehr zuordnen.",
  },
  {
    q: "Was darf ich nicht verschicken?",
    a: "Alles, was DHL und die Deutsche Post ausschließen, zum Beispiel Gefahrgut, Waffen, Betäubungsmittel und andere verbotene Gegenstände. Bei Verstößen sperren wir die Bestellung und arbeiten mit den Behörden zusammen.",
  },
  {
    q: "Ich habe meinen Bestell-Link verloren.",
    a: (
      <>
        Hast du eine E-Mail angegeben, schreib uns über das <Link href="/support" className="text-jade hover:underline">Support-Formular</Link> mit dieser Adresse. Ohne E-Mail können wir die Bestellung leider niemandem sicher zuordnen. Speichere den Link deshalb direkt nach dem Kauf.
      </>
    ),
  },
];

export function Faq() {
  return (
    <section id="faq" className="py-10">
      <SectionHead as="h1" kicker="FAQ" title="Häufige Fragen" text="Alles zu Absender, Abgabe, Tracking, Storno und Datenschutz." />
      <div className="mx-auto mt-10 max-w-3xl space-y-3">
        {FAQ.map((f, i) => (
          <details
            key={f.q}
            className="card group animate-fade-up overflow-hidden transition duration-300 open:border-jade/40 hover:border-mint/20"
            style={delay(i * 40)}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 font-medium text-mint [&::-webkit-details-marker]:hidden">
              {f.q}
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mint/5 transition duration-300 group-open:rotate-45 group-open:bg-jade group-open:text-ink">
                <Plus className="h-4 w-4" />
              </span>
            </summary>
            <div className="animate-fade-up px-6 pb-6 text-sm leading-relaxed text-mint/60">{f.a}</div>
          </details>
        ))}
      </div>

      <div className="mx-auto mt-10 flex max-w-3xl animate-fade-up flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
        <p className="text-mint/55">Deine Frage ist nicht dabei?</p>
        <Link href="/support" className="btn-secondary">
          <LifeBuoy className="h-4 w-4" />
          Support kontaktieren
        </Link>
      </div>
    </section>
  );
}
