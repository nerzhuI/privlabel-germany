import { CircleAlert } from "lucide-react";

export { Brand, SITE_NAME } from "./Brand";

export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <span className="flex animate-fade-in items-center gap-1.5 text-xs text-danger">
      <CircleAlert className="h-3.5 w-3.5 shrink-0" />
      {children}
    </span>
  );
}

/** Animationsverzögerung für gestaffelte Einblendungen. */
export function delay(ms: number): React.CSSProperties {
  return { animationDelay: `${ms}ms` };
}
