import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/ui";
import { requireAdmin } from "@/lib/adminSession";
import { PasswordForm } from "./PasswordForm";

export const dynamic = "force-dynamic";

// Liegt bewusst außerhalb von (panel): Wer sein Passwort ändern muss, kommt sonst nirgends hin.
export default async function PasswordPage() {
  const me = await requireAdmin({ allowPasswordChange: true });

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <div className="flex justify-center">
        <Brand suffix="Admin" />
      </div>
      {me.mustChangePassword ? (
        <p className="flex items-start gap-2 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Bevor es weitergeht, musst du ein eigenes Passwort festlegen. Das bisherige ist ein Standard- oder Startpasswort.
        </p>
      ) : (
        <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm text-mint/50 hover:text-mint">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Link>
      )}
      <PasswordForm username={me.username} />
    </main>
  );
}
