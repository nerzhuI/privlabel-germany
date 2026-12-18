"use client";

import { LoaderCircle, Trash2, TriangleAlert, X } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { deleteOrderByCustomer, type DeleteOrderState } from "@/app/actions";

type Situation = "done" | "paid" | "paid-voucher" | "pending" | "other";

const WARNING: Record<Situation, string> = {
  done: "Label und Sendungsnummer sind danach auch hier weg. Hast du das Label schon heruntergeladen, bleibt es gültig.",
  paid: "Du hast bereits bezahlt, dein Label ist aber noch nicht fertig. Nach dem Löschen können wir deine Zahlung keiner Bestellung mehr zuordnen: kein Label und keine Erstattung.",
  "paid-voucher": "Du hast mit Guthaben bezahlt, dein Label ist aber noch nicht fertig. Nach dem Löschen bekommst du den Betrag als neuen Guthaben-Code angezeigt. Notier ihn sofort, er wird nur einmal angezeigt.",
  pending: "Zahlst du nach dem Löschen noch, können wir die Zahlung keiner Bestellung mehr zuordnen.",
  other: "Wir können dir danach zu dieser Bestellung nicht mehr helfen.",
};

/** "Bestellung löschen" mit Bestätigungsdialog. Ohne Label/Sendungsnummer muss "delete" eingetippt werden. */
export function DeleteOrder({
  token,
  needsTyping,
  situation,
  triggerLabel = "Bestellung löschen",
  triggerClassName = "btn-danger",
}: {
  token: string;
  needsTyping: boolean;
  situation: Situation;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState<DeleteOrderState, FormData>(deleteOrderByCustomer, {});
  const ok = !needsTyping || typed.trim().toLowerCase() === "delete";

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={triggerClassName}>
        <Trash2 className="h-4 w-4" />
        {triggerLabel}
      </button>

      <dialog
        ref={dialog}
        onClose={() => setTyped("")}
        className="w-[calc(100%-2rem)] max-w-md rounded-3xl text-left border border-mint/15 bg-ink-800 p-0 text-mint shadow-2xl backdrop:bg-ink/80 backdrop:backdrop-blur-sm"
      >
        <form action={action} className="space-y-4 p-6">
          <input type="hidden" name="token" value={token} />
          <div className="flex items-start justify-between gap-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <TriangleAlert className="h-5 w-5 text-danger" /> Bestellung endgültig löschen?
            </h2>
            <button type="button" aria-label="Schließen" onClick={() => dialog.current?.close()} className="text-mint/40 hover:text-mint">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="text-sm text-mint/65">
            Wir löschen alles zu dieser Bestellung: Empfänger, E-Mail, Zahlungsreferenz, Sendungsnummer, Label, Protokoll und
            Support-Verlauf. Das lässt sich nicht rückgängig machen, und der Bestell-Link funktioniert danach nicht mehr.
          </p>
          <p className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{WARNING[situation]}</p>

          {needsTyping && (
            <label className="block space-y-1.5">
              <span className="text-sm text-mint/65">
                Zur Bestätigung <b className="font-mono text-mint">delete</b> eintippen:
              </span>
              <input
                name="confirmText"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="delete"
                className="input font-mono"
              />
            </label>
          )}

          {state.error && <p className="text-sm text-danger">{state.error}</p>}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" onClick={() => dialog.current?.close()} className="btn-secondary">
              Abbrechen
            </button>
            <button type="submit" disabled={!ok || pending} className="btn-danger disabled:cursor-not-allowed disabled:opacity-40">
              {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {pending ? "Lösche …" : "Endgültig löschen"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
