import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg" };
import { db } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; kind: string }> }) {
  const { token, kind } = await params;
  const order = await db.order.findUnique({ where: { publicToken: token } });
  const filePath = kind === "label" ? order?.labelPath : null;
  if (!order || !filePath) return new Response("Nicht gefunden", { status: 404 });

  const ext = path.extname(filePath).toLowerCase();
  const data = await readFile(filePath);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="label-${order.shipmentNo ?? order.id}${ext}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
