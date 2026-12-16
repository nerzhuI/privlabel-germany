"use client";

import { Link2, Mail, Send } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FieldError } from "@/components/ui";
import { SUBJECTS } from "@/lib/supportSubjects";
import { createTicket, replyTicket, type TicketFormState } from "./actions";

const textarea = "input min-h-32 resize-y leading-relaxed";

/** Neue Anfrage. Mit `orderToken` an eine Bestellung gekoppelt (dann ohne Bestell-Feld). */
export function NewTicketForm({ orderToken, compact }: { orderToken?: string; compact?: boolean }) {
  const [state, action] = useActionState<TicketFormState, FormData>(createTicket, {});
  const e = state.errors ?? {};
  const val = state.values ?? {};

  return (
    <form action={action} className="space-y-4">
      {orderToken && (
        <>
          <input type="hidden" name="orderRef" value={orderToken} />
          <input type="hidden" name="returnTo" value="order" />
        </>
      )}
      {/* Honeypot gegen Bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <div className="space-y-2">
        <span className="label">Thema</span>
        <div className="flex flex-wrap gap-2">
          {SUBJECTS.map((s, i) => (
            <label key={s} className="cursor-pointer">
              <input type="radio" name="subject" value={s} defaultChecked={val.subject ? val.subject === s : i === 0} className="peer sr-only" />
              <span className="chip transition duration-200 hover:border-mint/30 peer-checked:border-jade peer-checked:bg-jade/20 peer-checked:text-mint peer-focus-visible:ring-2 peer-focus-visible:ring-jade">
                {s}
              </span>
            </label>
          ))}
        </div>
        <FieldError>{e.subject}</FieldError>
      </div>

      <label className="block space-y-2">
        <span className="label">Nachricht</span>
        <textarea name="message" defaultValue={val.message} className={`${textarea} ${e.message ? "input-error" : ""}`} placeholder="Was ist passiert? Je genauer, desto schneller können wir helfen." />
        <FieldError>{e.message}</FieldError>
      </label>

      {!compact && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-2">
            <span className="label">Bestell-Link (optional)</span>
            <span className="group relative block">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 group-focus-within:text-jade" />
              <input name="orderRef" defaultValue={val.orderRef} className={`input pl-10 ${e.orderRef ? "input-error" : ""}`} placeholder="https://…/order/…" />
            </span>
            <FieldError>{e.orderRef}</FieldError>
          </label>
          <label className="block space-y-2">
            <span className="label">E-Mail (optional)</span>
            <span className="group relative block">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 group-focus-within:text-jade" />
              <input name="email" type="email" defaultValue={val.email} className={`input pl-10 ${e.email ? "input-error" : ""}`} />
            </span>
            <FieldError>{e.email}</FieldError>
          </label>
        </div>
      )}

      <SubmitButton className="btn-primary" pendingText="Wird gesendet …">
        <Send className="h-4 w-4" />
        Anfrage senden
      </SubmitButton>
    </form>
  );
}

/** Antwort auf eine bestehende Anfrage. */
export function ReplyForm({ token }: { token: string }) {
  const [state, action] = useActionState<TicketFormState, FormData>(replyTicket, {});
  const ref = useRef<HTMLFormElement>(null);

  // Nach erfolgreichem Senden Feld leeren
  useEffect(() => {
    if (!state.errors) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <textarea name="message" defaultValue={state.values?.message} className={`${textarea} min-h-24`} placeholder="Antwort schreiben …" />
      <FieldError>{state.errors?.message}</FieldError>
      <SubmitButton className="btn-secondary" pendingText="Wird gesendet …">
        <Send className="h-4 w-4" />
        Antworten
      </SubmitButton>
    </form>
  );
}
