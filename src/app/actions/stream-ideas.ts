"use server";

import { getCurrentAccess } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { CoremindError, voteIdea } from "@/lib/coremind";
import type { ActionResult } from "@/app/actions/application";

/**
 * 👍 für eine Stream-Idee – geht über den CoreMind-Bot, damit Portal und Discord-Karte
 * dieselben Stimmen haben (der Bot speichert sie und aktualisiert Karte und Top-Liste).
 */
export async function voteStreamIdeaAction(ideaId: string, on: boolean): Promise<ActionResult<{ count: number; mine: boolean }>> {
  const { user, access } = await getCurrentAccess();
  if (!user) return { ok: false, error: "Bitte zuerst mit Discord einloggen." };
  if (!/^\d{15,25}$/.test(ideaId) || typeof on !== "boolean") return { ok: false, error: "Ungültig." };
  if (access && !access.inGuild) return { ok: false, error: "Abstimmen können alle auf dem Treffpunkt-Discord – tritt erst dem Server bei." };
  if (!(await rateLimit(`stream-idea:${user.id}`, 40, 600)).ok) return { ok: false, error: "Zu viele Klicks – kurz warten." };
  try {
    const { idee } = await voteIdea(ideaId, user.discordId, on);
    return { ok: true, data: { count: idee.daumen, mine: idee.ja.includes(user.discordId) } };
  } catch (e) {
    if (e instanceof CoremindError && !e.retryable) return { ok: false, error: e.message };
    console.error("[stream-ideen]", e);
    return { ok: false, error: "Der Bot ist gerade nicht erreichbar – versuch es gleich nochmal." };
  }
}
