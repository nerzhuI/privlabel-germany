export const ORDER_STATUS: Record<string, { label: string; badge: string; dot: string }> = {
  PENDING_PAYMENT: { label: "Warte auf Zahlung", badge: "border-mint/15 text-mint/60", dot: "bg-mint/40" },
  PAID: { label: "Bezahlt · Label offen", badge: "border-jade/40 text-mint/80", dot: "bg-jade animate-pulse" },
  FULFILLED: { label: "Fertig", badge: "border-jade/50 bg-jade/15 text-mint", dot: "bg-mint" },
  FAILED: { label: "Fehler", badge: "border-danger/40 bg-danger/10 text-danger", dot: "bg-danger animate-pulse" },
  CANCELLED: { label: "Storniert", badge: "border-mint/10 text-mint/35 line-through", dot: "bg-mint/20" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = ORDER_STATUS[status] ?? { label: status, badge: "border-mint/15 text-mint/60", dot: "bg-mint/40" };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
