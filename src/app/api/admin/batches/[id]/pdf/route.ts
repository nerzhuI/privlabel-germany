import { readFile } from "node:fs/promises";
import { adminOrUnauthorized } from "@/lib/adminSession";
import { db } from "@/lib/db";

// Hochgeladenes Sammel-PDF zum Nachsehen (Seite über #page=n im Browser)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminOrUnauthorized();
  if (admin instanceof Response) return admin;
  const { id } = await params;
  const batch = await db.labelBatch.findUnique({ where: { id } });
  if (!batch?.pdfPath) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(await readFile(batch.pdfPath)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" },
  });
}
