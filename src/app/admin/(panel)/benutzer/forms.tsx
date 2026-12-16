"use client";

import { CircleCheck, KeyRound, ShieldCheck, ShieldOff, Trash2, TriangleAlert, UserPlus } from "lucide-react";
import { useActionState, useState } from "react";
import { createAdminUser, deleteAdminUser, resetAdminPassword, setUserRole, type FormState } from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";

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

export function CreateUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createAdminUser, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="username" required autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Benutzername" className="input" />
        <input name="password" type="password" required minLength={12} autoComplete="new-password" placeholder="Startpasswort (mind. 12 Zeichen)" className="input" />
      </div>
      <label className="flex items-center gap-2 text-sm text-mint/70">
        <input type="checkbox" name="isAdmin" className="accent-jade" />
        Admin-Rolle (Benutzer verwalten, Konfiguration, Wartungsmodus)
      </label>
      <Result state={state} />
      <SubmitButton pendingText="Lege an …" pending={pending}>
        <UserPlus className="h-4 w-4" /> Anlegen
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ id, username }: { id: string; username: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(resetAdminPassword, {});
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary px-3 py-2 text-xs">
        <KeyRound className="h-3.5 w-3.5" /> Passwort zurücksetzen
      </button>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input
        name="password"
        type="password"
        required
        minLength={12}
        autoComplete="new-password"
        placeholder={`Neues Startpasswort für ${username}`}
        className="input w-64 py-2 text-sm"
      />
      <SubmitButton className="btn-secondary px-3 py-2 text-xs" pendingText="…" pending={pending}>
        Setzen
      </SubmitButton>
      <div className="basis-full">
        <Result state={state} />
      </div>
    </form>
  );
}

export function DeleteUserButton({ id, username }: { id: string; username: string }) {
  return (
    <form action={deleteAdminUser}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="btn-danger px-3 py-2 text-xs" pendingText="…" confirm={`Benutzer „${username}“ endgültig löschen? Der Zugang ist sofort abgemeldet.`}>
        <Trash2 className="h-3.5 w-3.5" /> Löschen
      </SubmitButton>
    </form>
  );
}

export function RoleButton({ id, username, isAdmin }: { id: string; username: string; isAdmin: boolean }) {
  return (
    <form action={setUserRole}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="isAdmin" value={String(!isAdmin)} />
      <SubmitButton
        className="btn-secondary px-3 py-2 text-xs"
        pendingText="…"
        confirm={isAdmin ? `${username} die Admin-Rolle entziehen?` : `${username} zum Admin machen? Dann darf dieser Zugang Benutzer verwalten, die Konfiguration ändern und den Shop sperren.`}
      >
        {isAdmin ? <ShieldOff className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
        {isAdmin ? "Admin-Rolle entziehen" : "Zum Admin machen"}
      </SubmitButton>
    </form>
  );
}
