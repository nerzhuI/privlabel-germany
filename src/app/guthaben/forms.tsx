"use client";

import { ArrowRight, Bitcoin, CreditCard, FlaskConical, LoaderCircle, Search, Ticket, Wallet } from "lucide-react";
import { useActionState } from "react";
import { type BalanceState, type BuyState, buyVoucher, checkBalance } from "./actions";

function Dot() {
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-mint/25 transition peer-checked:border-jade peer-checked:bg-jade [&>span]:scale-0 peer-checked:[&>span]:scale-100">
      <span className="h-2 w-2 rounded-full bg-ink transition" />
    </span>
  );
}

function PayIcon({ id }: { id: string }) {
  const Icon = id === "btcpay" ? Bitcoin : id === "paypal_card" || id === "stripe" ? CreditCard : id === "paypal" ? Wallet : FlaskConical;
  return <Icon className="h-5 w-5 shrink-0 text-jade" />;
}

export function BuyForm({ amounts, methods }: { amounts: { cents: number; label: string }[]; methods: { id: string; label: string; hint?: string }[] }) {
  const [state, action, pending] = useActionState<BuyState, FormData>(buyVoucher, {});
  return (
    <form action={action} className="space-y-5">
      <div className="space-y-2">
        <span className="label">Betrag</span>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {amounts.map((a, i) => (
            <label key={a.cents} className="option items-center justify-center gap-2 py-4">
              <input type="radio" name="amount" value={a.cents} defaultChecked={state.amount ? state.amount === String(a.cents) : i === 1} className="peer sr-only" />
              <Dot />
              <span className="text-lg font-semibold text-mint">{a.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <span className="label">Bezahlen mit</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {methods.map((m, i) => (
            <label key={m.id} className="option items-center gap-3">
              <PayIcon id={m.id} />
              <span className="flex-1">
                <span className="block text-sm font-medium text-mint">{m.label}</span>
                {m.id === "btcpay" ? (
                  <span className="block text-xs text-jade">am anonymsten</span>
                ) : (
                  m.hint && <span className="block text-xs text-mint/45">{m.hint}</span>
                )}
              </span>
              <input type="radio" name="paymentMethod" value={m.id} defaultChecked={state.paymentMethod ? state.paymentMethod === m.id : i === 0} className="peer sr-only" />
              <Dot />
            </label>
          ))}
        </div>
      </div>

      {state.error && <p className="text-sm text-danger">{state.error}</p>}

      <button type="submit" disabled={pending} className="btn-primary group w-full py-3.5">
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Ticket className="h-4 w-4" />}
        {pending ? "Wird angelegt …" : "Guthaben kostenpflichtig kaufen"}
        {!pending && <ArrowRight className="h-4 w-4 transition duration-300 group-hover:translate-x-1" />}
      </button>
      <p className="text-center text-xs text-mint/40">Ohne Konto, ohne E-Mail. Nach der Zahlung siehst du deinen Code.</p>
    </form>
  );
}

export function BalanceForm() {
  const [state, action, pending] = useActionState<BalanceState, FormData>(checkBalance, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex gap-2">
        <input name="code" required placeholder="PL-XXXXX-XXXXX-XXXXX-XXXXX" autoComplete="off" spellCheck={false} className="input font-mono text-sm uppercase" />
        <button type="submit" disabled={pending} className="btn-secondary shrink-0 px-3" aria-label="Guthaben abfragen">
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </button>
      </div>
      {state.balance && (
        <p className="text-sm text-mint">
          Noch <b className="text-jade">{state.balance}</b> Guthaben
        </p>
      )}
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}
