/**
 * Schnittstelle zum CoreMind-Bot („Jannikjbi's Treffpunkt System“, /opt/coremind-bot auf dem Server).
 * Der Bot hält die Partnerliste und die Stream-Ideen aus Discord. Er ist nur im Docker-Netz erreichbar
 * (COREMIND_API_URL, z. B. http://coremind-bot:8790) und verlangt das Geheimnis COREMIND_API_SECRET.
 *
 *  - POST /partner, /creator         angenommene Partner-Anfrage eintragen (lib/partner/sync.ts)
 *  - GET  /ideen                     Stream-Ideen mit Daumen und Status (/stream-ideen)
 *  - POST /ideen/<id>/daumen         abstimmen – dieselben Daumen wie der Knopf in Discord
 *
 * Ohne `server-only`, weil auch der Worker den Partner-Abgleich nachholt.
 */
import { env } from "@/lib/env";

export class CoremindError extends Error {
  constructor(
    message: string,
    /** HTTP-Status vom Bot; 0 = nicht erreichbar */
    public status: number,
  ) {
    super(message);
  }
  /** Lohnt ein neuer Versuch? (Bot nicht erreichbar oder interner Fehler) */
  get retryable() {
    return this.status === 0 || this.status >= 500;
  }
}

export function coremindConfigured() {
  const e = env();
  return !!(e.COREMIND_API_URL && e.COREMIND_API_SECRET);
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, timeoutMs = 10_000): Promise<T> {
  const e = env();
  if (!e.COREMIND_API_URL || !e.COREMIND_API_SECRET) throw new CoremindError("Der Bot ist nicht verbunden (COREMIND_API_URL/COREMIND_API_SECRET fehlen).", 0);
  let res: Response;
  try {
    res = await fetch(e.COREMIND_API_URL.replace(/\/$/, "") + path, {
      method,
      headers: { authorization: `Bearer ${e.COREMIND_API_SECRET}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new CoremindError("Der Bot ist gerade nicht erreichbar.", 0);
  }
  const data = (await res.json().catch(() => null)) as (T & { fehler?: string }) | null;
  if (!res.ok) throw new CoremindError(data?.fehler || `Bot antwortet mit ${res.status}`, res.status);
  return data as T;
}

// ─── Stream-Ideen ─────────────────────────────────────────────

export const IDEA_STATUS = ["neu", "angenommen", "geplant", "umgesetzt", "abgelehnt", "doppelt"] as const;
export type IdeaStatus = (typeof IDEA_STATUS)[number];

export interface BotIdea {
  id: string;
  titel: string;
  text: string | null;
  autor: string;
  autorName: string | null;
  erstellt: number;
  geaendert: number | null;
  status: IdeaStatus;
  statusName: string;
  kommentar: string | null;
  daumen: number;
  /** Discord-IDs aller, die 👍 gedrückt haben */
  ja: string[];
  /** abgeschlossen (umgesetzt, abgelehnt, doppelt) – keine Stimmen mehr */
  zu: boolean;
  link: string;
}

export async function fetchIdeas() {
  return call<{ ideen: BotIdea[]; forum: string }>("GET", "/ideen", undefined, 15_000);
}

export async function voteIdea(ideaId: string, discordId: string, on?: boolean) {
  return call<{ idee: BotIdea }>("POST", `/ideen/${ideaId}/daumen`, { userId: discordId, ...(typeof on === "boolean" ? { an: on } : {}) });
}

// ─── Partner ──────────────────────────────────────────────────

export { PARTNER_TIERS, isPartnerTier, type PartnerTier } from "@/lib/partner/invite";
import type { PartnerTier } from "@/lib/partner/invite";

export async function addServerPartner(input: { einladung: string; kontakt: string[]; stufe: Exclude<PartnerTier, "creator">; beschreibung?: string | null }) {
  // Der Bot gleicht dabei Rollen und Partnerliste ab – das dauert bei vielen Mitgliedern etwas
  return call<{ neu: boolean; guildId: string; name: string; stufe: string; invite: string }>("POST", "/partner", input, 90_000);
}

export async function addCreatorPartner(input: { userId: string; links: string[]; name?: string | null; beschreibung?: string | null }) {
  return call<{ neu: boolean; name: string; links: string[] }>("POST", "/creator", input, 90_000);
}
