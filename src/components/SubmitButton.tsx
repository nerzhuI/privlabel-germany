"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";

type Props = {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  /** Rückfrage vor dem Absenden */
  confirm?: string;
  pending?: boolean;
};

/** Absende-Button mit Ladezustand, funktioniert in jedem <form>. */
export function SubmitButton({ children, className = "btn-primary", pendingText = "Bitte warten …", confirm, pending }: Props) {
  const status = useFormStatus();
  const busy = pending ?? status.pending;

  return (
    <button
      type="submit"
      disabled={busy}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {busy ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
