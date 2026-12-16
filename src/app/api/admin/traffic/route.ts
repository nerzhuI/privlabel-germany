import { adminOrUnauthorized } from "@/lib/adminSession";
import { trafficSnapshot } from "@/lib/traffic";

export const dynamic = "force-dynamic";

/** Live-Daten für Admin → Traffic. */
export async function GET() {
  const user = await adminOrUnauthorized();
  if (user instanceof Response) return user;
  return Response.json(await trafficSnapshot(), { headers: { "Cache-Control": "no-store" } });
}
