/**
 * Partner-Anfrage: Einladungslink und Angaben aus den Antworten lesen (rein, auch im Browser nutzbar).
 */

/** Stufen wie im CoreMind-Bot (partner.mjs → STUFEN) plus Creator. */
export const PARTNER_TIERS = [
  { key: "premium", label: "👑 Ehrengast", hint: "Unsere engsten Partner" },
  { key: "partner", label: "🍻 Stammgast", hint: "Befreundete Server" },
  { key: "klein", label: "🌱 Nachbar", hint: "Kleine Server von nebenan" },
  { key: "creator", label: "🎬 Creator", hint: "Content Creator (Person statt Server)" },
] as const;
export type PartnerTier = (typeof PARTNER_TIERS)[number]["key"];
export const isPartnerTier = (x: unknown): x is PartnerTier => PARTNER_TIERS.some((t) => t.key === x);

/** Frage-Keys der Partner-Anfrage (lib/setup/kinds-seed.ts) */
export const PARTNER_KEYS = {
  type: "partner.type",
  name: "partner.name",
  link: "partner.link",
  invite: "partner.invite",
  size: "partner.size",
} as const;

/** Antwort auf „Was seid ihr?“, bei der ein Einladungslink Pflicht ist. */
export const PARTNER_TYPE_SERVER = "Discord-Server";
export const PARTNER_TYPE_CREATOR = "Streamer / Content Creator";

/** Code aus einem Discord-Einladungslink (discord.gg/…, discord.com/invite/…) – sonst null. Wie einladungsCode im Bot. */
export function inviteCode(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const m = text.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?(?:[?#].*)?$/i);
  return m ? m[1] : null;
}

export interface PartnerAnswers {
  type: string | null;
  name: string | null;
  link: string | null;
  invite: string | null;
  size: string | null;
}

/** Antworten (Key → Wert) der Partner-Anfrage. */
export function partnerAnswers(rows: { key: string | null | undefined; value: unknown }[]): PartnerAnswers {
  const get = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  return { type: get(PARTNER_KEYS.type), name: get(PARTNER_KEYS.name), link: get(PARTNER_KEYS.link), invite: get(PARTNER_KEYS.invite), size: get(PARTNER_KEYS.size) };
}

/** Einladung für den Bot: eigenes Feld, sonst der allgemeine Link, falls er eine Einladung ist. */
export function partnerInvite(a: PartnerAnswers): string | null {
  for (const v of [a.invite, a.link]) {
    const code = inviteCode(v);
    if (code) return `https://discord.gg/${code}`;
  }
  return null;
}

/** Vorschlag für die Stufe beim Bot: Creator, sonst nach Größe (unter 100 → Nachbar), sonst Stammgast. */
export function suggestedTier(a: PartnerAnswers): "partner" | "klein" | "creator" {
  if (a.type === PARTNER_TYPE_CREATOR && !partnerInvite(a)) return "creator";
  if (a.size === "unter 100") return "klein";
  return "partner";
}

/** Links eines Creators (für die Partnerliste): der angegebene Link, wenn er http(s) ist. */
export function creatorLinks(a: PartnerAnswers): string[] {
  return [a.link]
    .filter((x): x is string => !!x)
    .flatMap((x) => x.split(/[\s,;]+/))
    .filter((x) => /^https?:\/\//i.test(x) && !inviteCode(x))
    .slice(0, 6);
}
