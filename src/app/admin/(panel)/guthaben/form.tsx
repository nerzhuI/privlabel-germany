"use client";

import { LoaderCircle, Ticket } from "lucide-react";
import { useActionState } from "react";
import { createVoucherAction, type VoucherFormState } from "@/app/admin/actions";
import { CopyField } from "@/components/CopyField";

export function CreateVoucherForm() {
  const [state, action, pending] = useActionState<VoucherFormState, FormData>(createVoucherAction, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <input name="euros" inputMode="decimal" placeholder="Betrag in €" required className="input" />
        <input name="reason" placeholder="Grund, z. B. Erstattung Ticket" required maxLength={100} className="input" />
      </div>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Ticket className="h-4 w-4" />}
        Code erstellen
      </button>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      {state.code && (
        <div className="space-y-2 pt-2">
          <p className="text-sm text-mint">Code über {state.amount} € (jetzt weitergeben, wird nicht noch einmal angezeigt):</p>
          <CopyField value={state.code} large />
        </div>
      )}
    </form>
  );
}
