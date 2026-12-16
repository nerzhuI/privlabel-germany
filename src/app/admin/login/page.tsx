"use client";

import { ArrowRight, KeyRound, LoaderCircle, User } from "lucide-react";
import { useActionState } from "react";
import { Brand, FieldError } from "@/components/ui";
import { login, type FormState } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-8 px-5">
      <div className="animate-fade-in">
        <Brand suffix="Admin" />
      </div>
      <form action={action} className="card w-full animate-fade-up space-y-5 p-7">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-mint">Anmelden</h1>
          <p className="mt-1 text-sm text-mint/50">Zugang nur für Betreiber</p>
        </div>
        <label className="group relative block">
          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 transition group-focus-within:text-jade" />
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Benutzername"
            autoFocus
            required
            className={`input pl-10 ${state.error ? "input-error" : ""}`}
          />
        </label>
        <label className="group relative block">
          <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint/30 transition group-focus-within:text-jade" />
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Passwort"
            required
            className={`input pl-10 ${state.error ? "input-error" : ""}`}
          />
        </label>
        <FieldError>{state.error}</FieldError>
        <button disabled={pending} className="btn-primary group w-full">
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          Anmelden
          {!pending && <ArrowRight className="h-4 w-4 transition duration-300 group-hover:translate-x-1" />}
        </button>
      </form>
    </main>
  );
}
