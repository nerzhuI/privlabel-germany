"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useActionState } from "react";
import type { FormState } from "@/app/admin/actions";
import { maintenanceAction, toggleAvailability } from "@/app/admin/settingsActions";
import { SubmitButton } from "@/components/SubmitButton";

export function Result({ state }: { state: FormState }) {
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

/** Schalter für eine Zahlart oder ein Produkt. Ein Klick schaltet um. */
export function ToggleSwitch({ kind, id, on, label }: { kind: "payments" | "products"; id: string; on: boolean; label: string }) {
  return (
    <form action={toggleAvailability}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="on" value={String(!on)} />
      <SwitchButton on={on} label={label} />
    </form>
  );
}

function SwitchButton({ on, label }: { on: boolean; label: string }) {
  return (
    <SubmitButton
      className={`group inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-xs font-medium transition disabled:opacity-60 ${
        on ? "bg-jade/20 text-mint" : "bg-mint/5 text-mint/45"
      }`}
      pendingText="…"
    >
      <span className="sr-only">{`${label} ${on ? "ausschalten" : "einschalten"}`}</span>
      <span aria-hidden className={`relative h-5 w-9 rounded-full transition ${on ? "bg-jade" : "bg-mint/15"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink transition-all ${on ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
      <span aria-hidden>{on ? "an" : "aus"}</span>
    </SubmitButton>
  );
}

export function MaintenanceForm({ on, message }: { on: boolean; message: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(maintenanceAction, {});
  return (
    <form action={action} className="space-y-3">
      <textarea
        name="message"
        defaultValue={message}
        maxLength={500}
        rows={2}
        placeholder="Hinweis für Kunden (optional), z. B. „Wir sind am 24.12. zurück.“"
        className="input resize-y text-sm"
      />
      <Result state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton
          className={on ? "btn-primary" : "btn-danger"}
          pending={pending}
          pendingText="…"
          name="on"
          value={String(!on)}
          confirm={on ? undefined : "Shop sperren? Kunden können dann keine neuen Bestellungen aufgeben."}
        >
          {on ? "Wartungsmodus beenden" : "Wartungsmodus einschalten"}
        </SubmitButton>
        {on && (
          <SubmitButton className="btn-secondary" pending={pending} pendingText="…" name="on" value="true">
            Nur Hinweis speichern
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
