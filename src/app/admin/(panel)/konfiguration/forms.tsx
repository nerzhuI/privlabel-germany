"use client";

import { Pencil, RotateCcw, Save } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/admin/actions";
import { saveEnvAction } from "@/app/admin/settingsActions";
import { SubmitButton } from "@/components/SubmitButton";
import type { EnvField } from "@/lib/settings";
import { Result } from "../einstellungen/forms";

export function EnvFieldForm({ field, defaultValue, overridden }: { field: EnvField; defaultValue: string; overridden: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(saveEnvAction, {});

  if (!open)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="btn-secondary px-3 py-2 text-xs">
          <Pencil className="h-3.5 w-3.5" /> Ändern
        </button>
        <Result state={state} />
      </div>
    );

  const input =
    field.type === "bool" ? (
      <select name="value" defaultValue={defaultValue || "true"} className="input py-2 text-sm">
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    ) : (
      <input
        name="value"
        type={field.type === "secret" ? "password" : field.type === "int" ? "number" : "text"}
        defaultValue={defaultValue}
        autoComplete="off"
        spellCheck={false}
        placeholder={field.type === "secret" ? "Neuer Wert" : field.hint}
        className="input py-2 font-mono text-sm"
      />
    );

  return (
    <form
      action={action}
      className="space-y-3 rounded-xl bg-ink-900/60 p-4"
    >
      <input type="hidden" name="key" value={field.key} />
      {input}
      <input
        name="password"
        type="password"
        required
        autoComplete="current-password"
        placeholder="Dein Passwort zur Bestätigung"
        className="input py-2 text-sm"
      />
      <Result state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton className="btn-primary px-3 py-2 text-xs" pending={pending} pendingText="Speichere …">
          <Save className="h-3.5 w-3.5" /> Speichern
        </SubmitButton>
        {overridden && (
          <SubmitButton
            className="btn-secondary px-3 py-2 text-xs"
            pending={pending}
            pendingText="…"
            name="reset"
            value="true"
            confirm={`${field.key} zurücksetzen? Dann gilt wieder der Wert aus der Server-.env.`}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Auf .env zurücksetzen
          </SubmitButton>
        )}
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary px-3 py-2 text-xs text-mint/50">
          Schließen
        </button>
      </div>
    </form>
  );
}
