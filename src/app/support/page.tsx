import { ArrowLeft, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { Brand, delay } from "@/components/ui";
import { NewTicketForm } from "./TicketForms";

export const metadata = { title: "Support – Privlabel Germany" };

export default function SupportPage() {
  return (
    <>
      <header className="mx-auto max-w-6xl animate-fade-in px-5 py-3">
        <Brand />
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-5 pb-24 pt-6">
        <Link href="/" className="group inline-flex items-center gap-1.5 text-sm text-mint/50 transition hover:text-mint">
          <ArrowLeft className="h-4 w-4 transition duration-300 group-hover:-translate-x-1" />
          Zurück zum Shop
        </Link>
        <div className="animate-fade-up">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-forest/40 text-mint">
            <LifeBuoy className="h-6 w-6" />
          </span>
          <h1 className="text-gradient mt-5 text-3xl font-semibold tracking-tight">Wie können wir helfen?</h1>
          <p className="mt-2 text-mint/55">
            Füge deinen Bestell-Link ein, dann sehen wir sofort, worum es geht. Unsere Antwort erscheint auf der
            Seite deiner Anfrage, auch ohne E-Mail.
          </p>
        </div>
        <section className="card animate-fade-up p-6" style={delay(120)}>
          <NewTicketForm />
        </section>
      </main>
    </>
  );
}
