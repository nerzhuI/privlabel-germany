import { Headset, User } from "lucide-react";
import type { SupportMessage } from "@prisma/client";

export const TICKET_STATUS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: "Wartet auf Antwort", cls: "border-jade/40 text-mint/80" },
  ANSWERED: { label: "Beantwortet", cls: "border-jade/50 bg-jade/15 text-mint" },
  CLOSED: { label: "Geschlossen", cls: "border-mint/10 text-mint/40" },
};

export function TicketBadge({ status }: { status: string }) {
  const s = TICKET_STATUS[status] ?? { label: status, cls: "border-mint/15 text-mint/60" };
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

/** Nachrichtenverlauf. `perspective` bestimmt, welche Seite rechts steht. */
export function Conversation({ messages, perspective }: { messages: SupportMessage[]; perspective: "CUSTOMER" | "ADMIN" }) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const mine = m.author === perspective;
        const isAdmin = m.author === "ADMIN";
        return (
          <li key={m.id} className={`flex animate-fade-up gap-3 ${mine ? "flex-row-reverse" : ""}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${isAdmin ? "bg-jade text-ink" : "bg-ink-600 text-mint/70"}`}>
              {isAdmin ? <Headset className="h-4 w-4" /> : <User className="h-4 w-4" />}
            </span>
            <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${mine ? "rounded-tr-md bg-forest/50 text-mint" : "rounded-tl-md bg-ink-700/80 text-mint/85"}`}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className="mt-1.5 text-[11px] text-mint/35">
                {isAdmin ? "Support" : "Kunde"} · {m.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
