"use client";

import { KeyRound, LoaderCircle } from "lucide-react";
import { useActionState } from "react";
import { changeOwnPassword, logout, type FormState } from "@/app/admin/actions";
import { FieldError } from "@/components/ui";

export function PasswordForm({ username }: { username: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeOwnPassword, {});
  return (
    <div className="card space-y-5 p-7">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-mint">
          <KeyRound className="h-5 w-5 text-jade" /> Passwort ändern
        </h1>
        <p className="mt-1 text-sm text-mint/50">Angemeldet als {username}. Danach sind alle anderen Sitzungen abgemeldet.</p>
      </div>
      <form action={action} className="space-y-4">
        {/* Benutzername für Passwort-Manager */}
        <input type="hidden" name="username" value={username} autoComplete="username" />
        <input name="current" type="password" required autoComplete="current-password" placeholder="Aktuelles Passwort" className="input" />
        <input name="next" type="password" required minLength={12} autoComplete="new-password" placeholder="Neues Passwort (mind. 12 Zeichen)" className="input" />
        <input name="confirm" type="password" required minLength={12} autoComplete="new-password" placeholder="Neues Passwort wiederholen" className="input" />
        <FieldError>{state.error}</FieldError>
        <button disabled={pending} className="btn-primary w-full">
          {pending && <LoaderCircle className="h-4 w-4 animate-spin" />}
          Passwort speichern
        </button>
      </form>
      <form action={logout}>
        <button className="w-full text-center text-sm text-mint/40 hover:text-mint">Abmelden</button>
      </form>
    </div>
  );
}
