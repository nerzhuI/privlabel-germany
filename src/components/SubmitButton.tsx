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
  /** Wird beim Absenden mitgeschickt (mehrere Buttons in einem Formular) */
  name?: string;
  value?: string;
};

/** Absende-Button mit Ladezustand, funktioniert in jedem <form>. */
export function SubmitButton({ children, className = "btn-primary", pendingText = "Bitte warten …", confirm, pending, name, value }: Props) {
  const status = useFormStatus();
  const busy = pending ?? status.pending;

  return (
    <button
      type="submit"
      name={name}
      value={value}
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
