"use client";

import { CircleCheck, FileUp, TriangleAlert } from "lucide-react";
import { useActionState } from "react";
import { uploadLabel, type LabelFormState } from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";

/** Upload für das manuell gekaufte Label. */
export function LabelForm({
  orderId,
  shipmentNo,
  hasLabel,
  needsNumber = true,
}: {
  orderId: string;
  shipmentNo?: string | null;
  hasLabel: boolean;
  /** false bei Päckchen (keine Sendungsverfolgung) */
  needsNumber?: boolean;
}) {
  const [state, action, pending] = useActionState<LabelFormState, FormData>(uploadLabel, {});

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={orderId} />
      <label className="block space-y-1.5">
        <span className="label">Sendungsnummer{!needsNumber && " (optional, Päckchen ohne Sendungsverfolgung)"}</span>
        <input
          name="shipmentNo"
          required={needsNumber}
          defaultValue={shipmentNo ?? ""}
          placeholder="z. B. 00340434161234567890"
          autoComplete="off"
          className="input font-mono"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="label">Label-Datei (PDF, PNG oder JPG, max. 10 MB){hasLabel && " – leer lassen, um das bisherige zu behalten"}</span>
        <input
          type="file"
          name="label"
          required={!hasLabel}
          accept="application/pdf,image/png,image/jpeg"
          className="input file:mr-3 file:rounded-lg file:border-0 file:bg-mint/10 file:px-3 file:py-1 file:text-mint"
        />
      </label>
      {state.error && (
        <p className="flex items-center gap-2 text-sm text-danger">
          <TriangleAlert className="h-4 w-4" /> {state.error}
        </p>
      )}
      {state.ok && !pending && (
        <p className="flex items-center gap-2 text-sm text-jade">
          <CircleCheck className="h-4 w-4" /> Gespeichert. Der Kunde sieht es jetzt auf seiner Bestellseite.
        </p>
      )}
      <SubmitButton className="btn-primary" pendingText="Lade hoch …" pending={pending}>
        <FileUp className="h-4 w-4" />
        {hasLabel ? "Label aktualisieren" : "Label freigeben"}
      </SubmitButton>
    </form>
  );
}
