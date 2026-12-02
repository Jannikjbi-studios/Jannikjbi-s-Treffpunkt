import { connection } from "next/server";
import { db } from "@/lib/db";
import { env, publicEnv } from "@/lib/env";
import { loadOverview, tokenMatches } from "@/lib/team/overview";

const notFound = () => new Response("Nicht gefunden", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Team-Übersicht für jannikjbi.de (Admin → Team): offene Vorgänge pro Art, nur Zahlen.
 * Nur mit `Authorization: Bearer <TEAM_UEBERSICHT_TOKEN>` – ohne Variable oder mit falschem Token: 404.
 */
export async function GET(req: Request) {
  await connection();
  if (!tokenMatches(req.headers.get("authorization"), env().TEAM_UEBERSICHT_TOKEN)) return notFound();
  const body = await loadOverview(db, publicEnv.appUrl.replace(/\/$/, ""));
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
