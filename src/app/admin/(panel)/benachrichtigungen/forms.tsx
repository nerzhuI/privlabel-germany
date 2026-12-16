"use client";

import { CircleCheck, Plus, Save, Send, Trash2, TriangleAlert } from "lucide-react";
import { useActionState } from "react";
import { deleteRecipient, saveRecipient, sendTestMailAction, type FormState } from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";

type EventInfo = { key: string; label: string; hint: string };

function Result({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p className="flex items-center gap-2 text-sm text-danger">
        <TriangleAlert className="h-4 w-4 shrink-0" /> {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p className="flex items-center gap-2 text-sm text-jade">
        <CircleCheck className="h-4 w-4 shrink-0" /> {state.ok}
      </p>
    );
  return null;
}

// Standard für neue Einträge: das, was man im Betrieb wirklich braucht
const DEFAULT_EVENTS = ["ORDER_PAID", "SUPPORT_MESSAGE", "PAYMENT_PROBLEM", "ORDER_DELETED"];

export function RecipientForm({
  events,
  recipient,
}: {
  events: EventInfo[];
  recipient?: { id: string; email: string; events: string[]; active: boolean };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRecipient, {});
  const selected = recipient?.events ?? DEFAULT_EVENTS;

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        {recipient && <input type="hidden" name="id" value={recipient.id} />}
        <div className="flex flex-wrap items-center gap-3">
          <input
            name="email"
            type="email"
            required
            defaultValue={recipient?.email}
            placeholder="name@beispiel.de"
            autoComplete="off"
            className="input max-w-sm flex-1"
          />
          {recipient && (
            <label className="flex items-center gap-2 text-sm text-mint/70">
              <input type="checkbox" name="active" defaultChecked={recipient.active} className="accent-jade" />
              aktiv
            </label>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {events.map((ev) => (
            <label key={ev.key} className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-mint/10 bg-ink-900/40 px-3 py-2.5 text-sm hover:border-mint/20">
              <input type="checkbox" name="events" value={ev.key} defaultChecked={selected.includes(ev.key)} className="mt-0.5 accent-jade" />
              <span>
                <span className="block text-mint/85">{ev.label}</span>
                <span className="block text-xs text-mint/40">{ev.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <Result state={state} />
        <SubmitButton className={recipient ? "btn-secondary" : "btn-primary"} pendingText="Speichere …" pending={pending}>
          {recipient ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {recipient ? "Speichern" : "Hinzufügen"}
        </SubmitButton>
      </form>
      {recipient && (
        <form action={deleteRecipient}>
          <input type="hidden" name="id" value={recipient.id} />
          <SubmitButton className="btn-danger px-3 py-2 text-xs" pendingText="…" confirm={`${recipient.email} aus dem Verteiler entfernen?`}>
            <Trash2 className="h-3.5 w-3.5" /> Entfernen
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

export function TestMailForm({ defaultEmail }: { defaultEmail: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendTestMailAction, {});
  return (
    <form action={action} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input name="email" type="email" required defaultValue={defaultEmail} placeholder="Testmail an …" className="input max-w-sm flex-1" />
        <SubmitButton className="btn-secondary" pendingText="Sende …" pending={pending}>
          <Send className="h-4 w-4" /> Testmail senden
        </SubmitButton>
      </div>
      <Result state={state} />
    </form>
  );
}
