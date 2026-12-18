import { Trash2 } from "lucide-react";
import Link from "next/link";
import { Brand, delay } from "@/components/ui";
import { CreditFromHash } from "./CreditFromHash";

export const metadata = { title: "Bestellung gelöscht" };

export default function OrderDeleted() {
  return (
    <>
      <header className="mx-auto max-w-6xl animate-fade-in px-5 py-3">
        <Brand />
      </header>
      <main className="mx-auto flex max-w-md flex-col items-center px-5 pb-24 pt-16 text-center">
        <span className="grid h-20 w-20 animate-scale-in place-items-center rounded-full bg-gradient-to-br from-forest/80 to-ink-600 text-mint">
          <Trash2 className="h-9 w-9" />
        </span>
        <h1 className="text-gradient mt-6 animate-fade-up text-3xl font-semibold tracking-tight" style={delay(150)}>
          Bestellung gelöscht
        </h1>
        <p className="mt-3 animate-fade-up text-mint/55" style={delay(220)}>
          Deine Bestellung und alle dazugehörigen Daten sind bei uns entfernt: Empfänger, E-Mail, Zahlungsreferenz, Sendungsnummer,
          Label und Support-Verlauf. Der Bestell-Link funktioniert nicht mehr.
        </p>
        <CreditFromHash />
        <Link href="/" className="btn-secondary mt-8 animate-fade-up" style={delay(300)}>
          Zur Startseite
        </Link>
      </main>
    </>
  );
}
