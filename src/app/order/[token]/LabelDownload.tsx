"use client";

import { Check, Download, LoaderCircle, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { deleteOrderByCustomer, type DeleteOrderState } from "@/app/actions";

const DELETE_DELAY = 5;

/**
 * "Label herunterladen" mit Dialog. Optional: direkt danach alle Bestelldaten löschen.
 * Dann wird das Label erst vollständig geladen und gespeichert, und erst danach (nach kurzem Countdown,
 * den man abbrechen kann) gelöscht, damit niemand ohne Label dasteht.
 */
export function LabelDownload({ token, isLetter, className = "btn-primary group" }: { token: string; isLetter: boolean; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wipe, setWipe] = useState(false);
  const [phase, setPhase] = useState<"ask" | "loading" | "countdown" | "error">("ask");
  const [left, setLeft] = useState(DELETE_DELAY);
  const [state, action, deleting] = useActionState<DeleteOrderState, FormData>(deleteOrderByCustomer, {});
  const href = `/api/files/${token}/label`;
  const what = isLetter ? "Marke" : "Label";

  // Countdown bis zum Löschen; danach Löschen auslösen (Server leitet auf /order/geloescht weiter)
  useEffect(() => {
    if (phase !== "countdown") return;
    if (left <= 0) {
      const fd = new FormData();
      fd.set("token", token);
      startTransition(() => action(fd));
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, left, token, action]);

  function close() {
    if (deleting) return;
    dialog.current?.close();
  }

  async function download() {
    if (!wipe) {
      // Normaler Download über den Browser (Datei kommt als Anhang, die Seite bleibt)
      const a = document.createElement("a");
      a.href = href;
      document.body.appendChild(a);
      a.click();
      a.remove();
      dialog.current?.close();
      return;
    }
    setPhase("loading");
    try {
      const res = await fetch(href, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `${what.toLowerCase()}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setLeft(DELETE_DELAY);
      setPhase("countdown");
    } catch {
      setPhase("error");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPhase("ask");
          dialog.current?.showModal();
        }}
        className={className}
      >
        <Download className="h-4 w-4 transition duration-300 group-hover:translate-y-0.5" />
        {what} herunterladen
      </button>

      <dialog
        ref={dialog}
        onCancel={(e) => deleting && e.preventDefault()}
        onClose={() => phase === "countdown" && setPhase("ask")}
        className="w-[calc(100%-2rem)] max-w-md rounded-3xl border border-mint/15 bg-ink-800 p-0 text-left text-mint shadow-2xl backdrop:bg-ink/80 backdrop:backdrop-blur-sm"
      >
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Download className="h-5 w-5 text-jade" /> {what} herunterladen
            </h2>
            <button type="button" aria-label="Schließen" onClick={close} className="text-mint/40 hover:text-mint">
              <X className="h-5 w-5" />
            </button>
          </div>

          {(phase === "ask" || phase === "loading" || phase === "error") && (
            <>
              <p className="text-sm text-mint/65">Du bekommst dein {what} als PDF. Druck es am besten gleich aus.</p>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                  wipe ? "border-jade/60 bg-jade/10" : "border-mint/10 bg-ink-900/50 hover:border-mint/25"
                }`}
              >
                <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-jade" />
                <span className="space-y-1">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-mint">
                    <ShieldCheck className="h-4 w-4 text-jade" /> Danach alle Daten zu dieser Bestellung löschen
                  </span>
                  <span className="block text-xs text-mint/50">
                    Empfänger, E-Mail, Sendungsnummer, {what}-Datei, Zahlungsreferenz und Verlauf werden bei uns endgültig entfernt.
                    Das {what} bleibt gültig, lässt sich hier aber nicht noch einmal herunterladen.
                  </span>
                </span>
              </label>

              {phase === "error" && (
                <p className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
                  <TriangleAlert className="h-4 w-4 shrink-0" /> Download fehlgeschlagen. Es wurde nichts gelöscht. Bitte versuch es noch einmal.
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button type="button" onClick={close} className="btn-secondary">
                  Abbrechen
                </button>
                <button type="button" onClick={download} disabled={phase === "loading"} className="btn-primary disabled:opacity-60">
                  {phase === "loading" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {phase === "loading" ? "Lade …" : wipe ? "Herunterladen und löschen" : "Herunterladen"}
                </button>
              </div>
            </>
          )}

          {phase === "countdown" && (
            <>
              <p className="flex items-start gap-2 rounded-xl border border-jade/40 bg-jade/10 p-3 text-sm text-mint">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-jade" />
                <span>
                  {what} heruntergeladen. Prüf kurz, ob die Datei bei dir gespeichert ist
                  {left > 0 ? `, wir löschen deine Bestelldaten in ${left} Sekunde${left === 1 ? "" : "n"}.` : "."}
                </span>
              </p>
              {state.error && <p className="text-sm text-danger">{state.error}</p>}
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {!deleting && left > 0 && (
                  <button type="button" onClick={() => setPhase("ask")} className="btn-secondary">
                    Stopp, nicht löschen
                  </button>
                )}
                {state.error && !deleting ? (
                  <button type="button" onClick={close} className="btn-secondary">
                    Schließen
                  </button>
                ) : (
                  <button type="button" disabled className="btn-danger opacity-70">
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    {deleting || left <= 0 ? "Lösche …" : `Löschen in ${left} s`}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
