import { adminOrUnauthorized } from "@/lib/adminSession";
import { db } from "@/lib/db";
import { buildDhlCsv, encodeCp1252 } from "@/lib/dhlCsv";

// Importdatei für die DHL Online Frankierung (Datenimport → CSV)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminOrUnauthorized();
  if (admin instanceof Response) return admin;
  const { id } = await params;
  const batch = await db.labelBatch.findUnique({
    where: { id },
    include: { orders: { where: { status: "PAID" }, orderBy: { batchPos: "asc" } } },
  });
  if (!batch) return new Response("Nicht gefunden", { status: 404 });
  if (batch.orders.length === 0) return new Response("Keine offenen Bestellungen in diesem Sammelauftrag", { status: 409 });

  let csv: string;
  try {
    csv = buildDhlCsv(batch.orders);
  } catch (err) {
    return new Response(err instanceof Error ? err.message : String(err), { status: 500 });
  }
  const date = batch.createdAt.toISOString().slice(0, 16).replace(/\D/g, ""); // nur Ziffern, z. B. 202612161334
  return new Response(new Uint8Array(encodeCp1252(csv)), {
    headers: {
      "Content-Type": "text/csv; charset=windows-1252",
      "Content-Disposition": `attachment; filename="dhl-import-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
