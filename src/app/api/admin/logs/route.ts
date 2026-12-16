import { adminOrUnauthorized } from "@/lib/adminSession";
import { logsAfter } from "@/lib/logBuffer";

export const dynamic = "force-dynamic";

/** Server-Log für den Logviewer: ?after=<Nummer> liefert nur neue Einträge. */
export async function GET(req: Request) {
  const user = await adminOrUnauthorized();
  if (user instanceof Response) return user;
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return Response.json(logsAfter(after), { headers: { "Cache-Control": "no-store" } });
}
