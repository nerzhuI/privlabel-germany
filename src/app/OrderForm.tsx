"use client";

import {
  Ticket,
  ArrowRight,
  Box,
  Check,
  CreditCard,
  Bitcoin,
  FlaskConical,
  Hash,
  Home,
  Info,
  LoaderCircle,
  Lock,
  Mail,
  MapPin,
  Package,
  Printer,
  Building2,
  Send,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { FieldError, delay } from "@/components/ui";
import { createOrder, type OrderFormState } from "./actions";

type Kind = "PARCEL" | "LETTER";

type Props = {
  products: { code: string; kind: Kind; name: string; short: string; description: string; price: string; tracking: boolean; packstation: boolean }[];
  paymentMethods: { id: string; label: string; hint?: string }[];
  initialProduct?: string;
};

function Field({
  label,
  name,
  error,
  icon: Icon,
  className,
  ...rest
}: { label: string; name: string; error?: string; icon?: LucideIcon } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block space-y-2 ${className ?? ""}`}>
      <span className="label">{label}</span>
      <span className="group relative block">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 transition group-focus-within:text-jade" />
        )}
        <input name={name} className={`input ${Icon ? "pl-10" : ""} ${error ? "input-error" : ""}`} {...rest} />
      </span>
      <FieldError>{error}</FieldError>
    </label>
  );
}

/** Kreis-Indikator für Radio-Karten (wird über das versteckte Input davor gesteuert). */
function Indicator() {
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-mint/25 transition duration-300 peer-checked:border-jade peer-checked:bg-jade [&>svg]:scale-0 peer-checked:[&>svg]:scale-100">
      <Check className="h-3 w-3 text-ink transition duration-300" strokeWidth={3} />
    </span>
  );
}

function Step({ n, icon: Icon, title, hint, children, ms }: { n: number; icon: LucideIcon; title: string; hint?: string; children: React.ReactNode; ms: number }) {
  return (
    <section className="card animate-fade-up p-5 sm:p-7" style={delay(ms)}>
      <div className="mb-5 flex items-start gap-4">
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-forest/40 text-mint">
          <Icon className="h-5 w-5" />
          <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-jade text-[10px] font-bold text-ink">
            {n}
          </span>
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-mint">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-mint/50">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function OrderForm({ products, paymentMethods, initialProduct }: Props) {
  const [state, action, pending] = useActionState<OrderFormState, FormData>(createOrder, {});
  const e = state.errors ?? {};
  const val = state.values ?? {};

  const [toPackstation, setToPackstation] = useState(val.toPackstation === "on");
  const [senderMode, setSenderMode] = useState<"company" | "own">(val.senderMode === "own" ? "own" : "company");
  const [payMethod, setPayMethod] = useState(val.paymentMethod ?? paymentMethods[0]?.id);
  const [productCode, setProductCode] = useState(val.productCode ?? initialProduct ?? products[1]?.code);
  const selected = products.find((p) => p.code === productCode);
  const [kind, setKind] = useState<Kind>(selected?.kind ?? "PARCEL");
  const isLetter = kind === "LETTER";
  // Packstation nur, wenn das gewählte Produkt dorthin darf (bei Briefen: Groß-, Maxibrief, Warensendung)
  const canPackstation = selected?.packstation !== false;
  const usePackstation = toPackstation && canPackstation;
  const visible = products.filter((p) => p.kind === kind);

  // Auswahl aus der Produktübersicht (?p=CODE) übernehmen, auch ohne Neuladen.
  // Bewusst während des Renderns statt in einem Effect (React: "Adjusting state when a prop changes").
  const [prevInitial, setPrevInitial] = useState(initialProduct);
  if (initialProduct !== prevInitial) {
    setPrevInitial(initialProduct);
    const p = products.find((x) => x.code === initialProduct);
    if (p) {
      setProductCode(p.code);
      setKind(p.kind);
    }
  }

  function switchKind(k: Kind) {
    setKind(k);
    const first = products.find((p) => p.kind === k);
    if (selected?.kind !== k && first) setProductCode(first.code);
  }

  return (
    <form
      // Absenden ohne das automatische Zurücksetzen von React, sonst verlieren
      // Schalter und Auswahlkarten nach einem Validierungsfehler ihren Zustand
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start"
    >
      <div className="space-y-6">
        <Step n={1} icon={Package} title="Produkt wählen" hint="Maße und Gewicht nach Vorgaben von DHL bzw. Deutscher Post" ms={350}>
          {/* Umschalter Paket / Brief */}
          <div className="relative mb-5 grid grid-cols-2 rounded-2xl border border-mint/10 bg-ink-900/60 p-1">
            <span
              className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-forest/70 shadow-[0_0_0_1px_rgba(64,138,113,0.6)] transition-transform duration-300 ease-out ${isLetter ? "translate-x-full" : ""}`}
            />
            {(["PARCEL", "LETTER"] as Kind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchKind(k)}
                className={`relative z-10 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition ${kind === k ? "text-mint" : "text-mint/50 hover:text-mint/80"}`}
              >
                {k === "PARCEL" ? <Package className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                {k === "PARCEL" ? "Paket & Päckchen" : "Brief & Warensendung"}
              </button>
            ))}
          </div>

          <div key={kind} className="grid animate-fade-up grid-cols-2 gap-3 xl:grid-cols-3">
            {visible.map((p, i) => (
              <label key={p.code} className="option flex-col gap-3 p-3.5 sm:gap-4 sm:p-4">
                <span className="flex items-start justify-between">
                  {isLetter ? (
                    <Mail className="text-jade" style={{ width: iconSize(i, visible.length), height: iconSize(i, visible.length) }} strokeWidth={1.6} />
                  ) : (
                    <Box className="text-jade" style={{ width: iconSize(i, visible.length), height: iconSize(i, visible.length) }} strokeWidth={1.6} />
                  )}
                  <input
                    type="radio"
                    name="productCode"
                    value={p.code}
                    checked={productCode === p.code}
                    onChange={() => setProductCode(p.code)}
                    className="peer sr-only"
                  />
                  <Indicator />
                </span>
                <span>
                  <span className="block font-medium text-mint">{p.name}</span>
                  <span className="mt-0.5 block text-xs text-mint/45">{p.description}</span>
                </span>
                <span className="text-xl font-semibold tracking-tight text-mint">{p.price}</span>
              </label>
            ))}
          </div>
          <FieldError>{e.productCode}</FieldError>
        </Step>

        <Step n={2} icon={Printer} title="Was du bekommst" ms={430}>
          <div className="flex animate-fade-up items-start gap-4 rounded-2xl border border-jade/40 bg-forest/20 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint/5 text-jade">
              <Printer className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-medium text-mint">{isLetter ? "Briefmarke als PDF" : "Versandetikett als PDF"}</span>
              <span className="mt-0.5 block text-xs text-mint/45">
                {isLetter
                  ? "Ausdrucken, oben rechts auf den Umschlag kleben und in den Briefkasten werfen."
                  : "Ausdrucken, aufkleben und an einer Packstation oder in der Filiale abgeben."}
              </span>
            </span>
          </div>
        </Step>

        <Step
          n={3}
          icon={MapPin}
          title="Empfänger"
          hint={isLetter ? "Pflicht: Die Adresse wird mit der Marke gedruckt." : "Pflicht: DHL druckt die Adresse auf das Label und sortiert danach."}
          ms={510}
        >
          <div className="space-y-4">
            <Field label="Name" name="name" icon={User} defaultValue={val.name} error={e.name} autoComplete="off" />

            <label className={`flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-mint/10 bg-ink-900/40 px-4 py-3 transition hover:border-mint/20 ${canPackstation ? "" : "hidden"}`}>
              <span className="flex items-center gap-3 text-sm">
                <Home className="h-4 w-4 text-jade" />
                An eine Packstation des Empfängers
              </span>
              <input
                type="checkbox"
                name="toPackstation"
                checked={usePackstation}
                onChange={(ev) => setToPackstation(ev.target.checked)}
                className="peer sr-only"
              />
              {/* Schalter */}
              <span className="relative h-6 w-11 shrink-0 rounded-full bg-mint/15 transition duration-300 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-mint after:transition-all after:duration-300 peer-checked:bg-jade peer-checked:after:translate-x-5 peer-checked:after:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-jade" />
            </label>

            {!canPackstation && isLetter && (
              <p className="text-xs text-mint/45">
                {selected?.name} kann nicht an eine Packstation gehen. Groß-, Maxibrief und Warensendung schon.
              </p>
            )}

            {/* key sorgt dafür, dass der Wechsel sanft einblendet */}
            <div key={usePackstation ? "ps" : "addr"} className="animate-fade-up">
              {usePackstation ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Packstation-Nr." name="lockerId" icon={Hash} defaultValue={val.lockerId} error={e.lockerId} inputMode="numeric" maxLength={3} />
                  <Field label="Postnummer" name="postNumber" icon={Hash} defaultValue={val.postNumber} error={e.postNumber} inputMode="numeric" />
                </div>
              ) : (
                <div className="grid grid-cols-[1fr_6.5rem] gap-4">
                  <Field label="Straße" name="street" icon={MapPin} defaultValue={val.street} error={e.street} />
                  <Field label="Nr." name="houseNumber" defaultValue={val.houseNumber} error={e.houseNumber} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-[7.5rem_1fr] gap-4">
              <Field label="PLZ" name="postalCode" defaultValue={val.postalCode} error={e.postalCode} inputMode="numeric" maxLength={5} />
              <Field label="Ort" name="city" defaultValue={val.city} error={e.city} />
            </div>
          </div>
        </Step>

        <Step
          n={4}
          icon={Send}
          title="Absender"
          hint="Wer steht als Absender auf der Sendung? Unzustellbares geht an diese Adresse zurück."
          ms={550}
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { id: "company", icon: Building2, title: "Musterabsender", text: "Deine Daten tauchen nicht auf." },
                  { id: "own", icon: User, title: "Eigener Absender", text: "Du bestimmst Name und Adresse. Rückläufer gehen an dich." },
                ] as const
              ).map((o) => (
                <label key={o.id} className="option items-start gap-3">
                  <o.icon className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
                  <span className="flex-1">
                    <span className="block text-sm font-medium text-mint">{o.title}</span>
                    <span className="block text-xs text-mint/45">{o.text}</span>
                  </span>
                  <input
                    type="radio"
                    name="senderMode"
                    value={o.id}
                    checked={senderMode === o.id}
                    onChange={() => setSenderMode(o.id)}
                    className="peer sr-only"
                  />
                  <Indicator />
                </label>
              ))}
            </div>

            {senderMode === "own" && (
              <div className="animate-fade-up space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Name" name="senderName" icon={User} defaultValue={val.senderName} error={e.senderName} maxLength={35} autoComplete="off" />
                  <Field
                    label="Zusatz (optional)"
                    name="senderName2"
                    placeholder="z. B. Firma oder c/o"
                    defaultValue={val.senderName2}
                    error={e.senderName2}
                    maxLength={35}
                    autoComplete="off"
                  />
                </div>
                <div className="grid grid-cols-[1fr_6.5rem] gap-4">
                  <Field label="Straße" name="senderStreet" icon={MapPin} defaultValue={val.senderStreet} error={e.senderStreet} maxLength={35} />
                  <Field label="Nr." name="senderHouse" defaultValue={val.senderHouse} error={e.senderHouse} maxLength={10} />
                </div>
                <div className="grid grid-cols-[7.5rem_1fr] gap-4">
                  <Field label="PLZ" name="senderZip" defaultValue={val.senderZip} error={e.senderZip} inputMode="numeric" maxLength={5} />
                  <Field label="Ort" name="senderCity" defaultValue={val.senderCity} error={e.senderCity} maxLength={35} />
                </div>
                <p className="flex gap-2 text-xs text-mint/45">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                  Die Absenderadresse wird auf das Label gedruckt und geht an DHL. Kann die Sendung nicht zugestellt werden, kommt sie dorthin
                  zurück.
                </p>
              </div>
            )}
          </div>
        </Step>

        <Step n={5} icon={CreditCard} title="Bezahlen" ms={630}>
          <div className="space-y-5">
            <div className="space-y-2">
              <Field
                label="E-Mail (optional)"
                name="email"
                type="email"
                icon={Mail}
                placeholder="Leer lassen, wenn du keine willst"
                defaultValue={val.email}
                error={e.email}
              />
              <p className="flex gap-2 text-xs text-mint/45">
                <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                Ohne E-Mail findest du Sendungsnummer und Label nur über deinen Bestell-Link. Mit E-Mail sagen wir dir Bescheid, sobald es fertig ist.
              </p>
            </div>

            <div className="space-y-2">
              <span className="label">Zahlart</span>
              <div className="grid gap-3 sm:grid-cols-2">
                {paymentMethods.map((m, i) => (
                  <label key={m.id} className="option items-center gap-3">
                    <PaymentIcon id={m.id} />
                    <span className="flex-1">
                      <span className="block text-sm font-medium text-mint">{m.label}</span>
                      {m.hint && <span className="block text-xs text-mint/45">{m.hint}</span>}
                    </span>
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={m.id}
                      defaultChecked={val.paymentMethod ? val.paymentMethod === m.id : i === 0}
                      onChange={() => setPayMethod(m.id)}
                      className="peer sr-only"
                    />
                    <Indicator />
                  </label>
                ))}
              </div>
              {payMethod === "voucher" && (
                <div className="animate-fade-up space-y-2 pt-2">
                  <Field
                    label="Guthaben-Code"
                    name="voucherCode"
                    icon={Ticket}
                    placeholder="PL-XXXXX-XXXXX-XXXXX-XXXXX"
                    defaultValue={val.voucherCode}
                    error={e.voucherCode}
                  />
                  <p className="flex gap-2 text-xs text-mint/45">
                    <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                    <span>
                      Wir speichern nicht, mit welchem Code diese Bestellung bezahlt wurde.{" "}
                      <Link href="/guthaben" className="text-jade hover:underline">
                        Noch kein Guthaben?
                      </Link>
                    </span>
                  </p>
                </div>
              )}
              {paymentMethods.length === 0 && <FieldError>Keine Zahlart aktiv.</FieldError>}
              <FieldError>{e.paymentMethod}</FieldError>
            </div>

            <label className="flex cursor-pointer items-start gap-3 text-sm text-mint/70">
              <input type="checkbox" name="terms" defaultChecked={val.terms === "on"} className="peer sr-only" />
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-mint/25 transition duration-300 peer-checked:border-jade peer-checked:bg-jade peer-focus-visible:ring-2 peer-focus-visible:ring-jade [&>svg]:scale-0 peer-checked:[&>svg]:scale-100">
                <Check className="h-3.5 w-3.5 text-ink transition duration-300" strokeWidth={3} />
              </span>
              <span>Ich versichere, dass die Sendung keine verbotenen oder gefährlichen Inhalte enthält.</span>
            </label>
            <FieldError>{e.terms}</FieldError>
          </div>
        </Step>
      </div>

      {/* Zusammenfassung, auf großen Bildschirmen mitlaufend */}
      <aside className="card animate-fade-up p-6 lg:sticky lg:top-28" style={delay(450)}>
        <p className="label">Deine Bestellung</p>
        <div key={productCode} className="mt-4 flex animate-fade-in items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-jade/40 to-forest/40">
            {selected?.kind === "LETTER" ? (
              <Mail className="h-7 w-7 text-mint" strokeWidth={1.5} />
            ) : (
              <Package className="h-7 w-7 text-mint" strokeWidth={1.5} />
            )}
          </span>
          <div>
            <p className="font-medium text-mint">{selected?.name}</p>
            <p className="text-xs text-mint/45">
              {selected?.kind === "LETTER" ? "Briefmarke als PDF" : "Versandetikett als PDF"}
            </p>
          </div>
        </div>

        <dl className="mt-6 space-y-2 border-t border-mint/10 pt-5 text-sm">
          <div className="flex justify-between text-mint/60">
            <dt>Sendungsverfolgung</dt>
            <dd>{selected?.tracking === false ? "nicht enthalten" : "inklusive"}</dd>
          </div>
          <div className="flex justify-between text-mint/60">
            <dt>Absender</dt>
            <dd>{senderMode === "own" ? "eigener" : "Musterabsender"}</dd>
          </div>
          <div className="flex items-end justify-between pt-3">
            <dt className="text-mint/60">Gesamt</dt>
            <dd key={selected?.price} className="animate-fade-up text-3xl font-semibold tracking-tight text-mint">
              {selected?.price}
            </dd>
          </div>
        </dl>

        <button type="submit" disabled={pending} className="btn-primary group mt-6 w-full py-3.5">
          {pending ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Wird angelegt …
            </>
          ) : (
            <>
              Kostenpflichtig bestellen
              <ArrowRight className="h-4 w-4 transition duration-300 group-hover:translate-x-1" />
            </>
          )}
        </button>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-mint/40">
          <Lock className="h-3 w-3" />
          Deine Daten gehen nicht an DHL oder die Post
        </p>
      </aside>
    </form>
  );
}

/** Icon wächst mit der Produktgröße, von 18 bis 32 px, egal wie viele Produkte es gibt. */
function iconSize(i: number, count: number) {
  return 18 + Math.round((i / Math.max(count - 1, 1)) * 14);
}

function PaymentIcon({ id }: { id: string }) {
  const Icon = id === "btcpay" ? Bitcoin : id === "paypal_card" || id === "stripe" ? CreditCard : id === "paypal" ? Wallet : id === "voucher" ? Ticket : FlaskConical;
  return <Icon className="h-5 w-5 shrink-0 text-jade" />;
}
