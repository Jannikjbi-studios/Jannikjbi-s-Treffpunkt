/**
 * Kanal-Posts für Janniks Discord (läuft im Worker, alle 10 Minuten):
 *  1. Meilensteine: YouTube-Abos und Twitch-Follower (von jannikjbi.de/api/stats). Nur bei runden
 *     Zahlen (bis 500 alle 50, bis 2.000 alle 100, bis 10.000 alle 500, danach alle 1.000) eine
 *     Ankündigung als Embed. Der erste Lauf merkt sich nur den Stand (keine Ankündigung).
 *  2. Neue Clips/Shorts: Twitch-Clips und YouTube-Shorts (jannikjbi.de/api/neu), die der Bot
 *     noch nicht kennt. Beim allerersten Lauf wird nur gemerkt, was es schon gibt (kein Nachposten).
 *  3. Streamplan: EINE Nachricht mit dem Plan der Woche (jannikjbi.de/api/streamplan), die der Bot
 *     bearbeitet – jeden Sonntag ab 18 Uhr (deutsche Zeit) auf die neue Woche und zwischendurch,
 *     wenn sich der Plan ändert. Wird sie gelöscht, postet er sie neu.
 *
 * Kanäle (IDs sind keine Geheimnisse, darum mit Standardwert):
 *   DISCORD_MEILENSTEIN_CHANNEL_ID, DISCORD_CLIPS_CHANNEL_ID, DISCORD_STREAMPLAN_CHANNEL_ID
 * Feste Schrittweite statt runder Zahlen: KANAL_MEILENSTEIN_SCHRITT. Abschalten: KANAL_POSTS=false
 * Stand in der Tabelle Setting unter „kanal:…“.
 */
import type { PrismaClient } from "@prisma/client";
import type { RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10";
import type { DiscordApi } from "@/lib/discord/client";

export const KANAL_STANDARD = {
  meilensteine: "1573541649743614075",
  clips: "1573541543682515105",
  streamplan: "1573541542281347245",
} as const;

const ID = /^\d{15,25}$/;
const SEITE = () => (process.env.JANNIKJBI_URL || "https://jannikjbi.de").replace(/\/$/, "");

export function kanaele(env: Record<string, string | undefined> = process.env) {
  const pick = (name: string, fallback: string) => (ID.test((env[name] ?? "").trim()) ? env[name]!.trim() : fallback);
  return {
    meilensteine: pick("DISCORD_MEILENSTEIN_CHANNEL_ID", KANAL_STANDARD.meilensteine),
    clips: pick("DISCORD_CLIPS_CHANNEL_ID", KANAL_STANDARD.clips),
    streamplan: pick("DISCORD_STREAMPLAN_CHANNEL_ID", KANAL_STANDARD.streamplan),
  };
}

/** Feste Schrittweite aus der Umgebung, sonst undefined = runde Zahlen. */
export function schritt(env: Record<string, string | undefined> = process.env): number | undefined {
  const n = Number(env.KANAL_MEILENSTEIN_SCHRITT);
  return Number.isInteger(n) && n >= 5 && n <= 10_000 ? n : undefined;
}

/** Abstand der runden Zahlen in dieser Größenordnung: 50, 100, 500 oder 1.000. */
export const rundeSchritt = (zahl: number) => (zahl < 500 ? 50 : zahl < 2_000 ? 100 : zahl < 10_000 ? 500 : 1_000);

// ─── Reine Funktionen (getestet) ───────────────────────────────

/** Höchste runde Zahl, die erreicht ist (z. B. 163 → 150, 1.234 → 1.200). */
export const meilenstein = (zahl: number, step?: number) => {
  const s = step ?? rundeSchritt(zahl);
  return Math.floor(zahl / s) * s;
};

/** Die nächste runde Zahl über `zahl`. */
export const naechstesZiel = (zahl: number, step?: number) => {
  const m = meilenstein(zahl, step);
  return m + (step ?? rundeSchritt(m));
};

/**
 * Was ist zu posten? `alt` = zuletzt angekündigte runde Zahl (undefined = noch nie gelaufen).
 * Erster Lauf: nur merken. Sonst nur, wenn eine neue runde Zahl erreicht ist
 * (bei einem Sprung über mehrere nur die höchste – kein Spam). Fällt die Zahl, passiert nichts.
 */
export function meilensteinPost(alt: number | undefined, zahl: number, step?: number): { posten: number | null; merken: number } {
  const m = meilenstein(zahl, step);
  if (alt === undefined) return { posten: null, merken: m };
  if (m > alt && m > 0) return { posten: m, merken: m };
  return { posten: null, merken: Math.max(alt, 0) };
}

const PLATTFORM = {
  youtube: { name: "YouTube", wort: "Abos", farbe: 0xff0033, url: "https://www.youtube.com/@jannikjbi" },
  twitch: { name: "Twitch", wort: "Follower", farbe: 0x9146ff, url: "https://www.twitch.tv/jannikjbi" },
} as const;
export type Plattform = keyof typeof PLATTFORM;

export function meilensteinNachricht(p: Plattform, zahl: number, step?: number, now = new Date()): RESTPostAPIChannelMessageJSONBody {
  const P = PLATTFORM[p];
  const de = (n: number) => n.toLocaleString("de-DE");
  return {
    embeds: [
      {
        color: P.farbe,
        title: `🎉 ${de(zahl)} ${P.wort} auf ${P.name}!`,
        url: P.url,
        description: `Danke an jeden Einzelnen von euch 💛\n\nNächstes Ziel: **${de(naechstesZiel(zahl, step))} ${P.wort}**`,
        footer: { text: "Jannikjbi's Treffpunkt" },
        timestamp: now.toISOString(),
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

export interface NeuItem {
  id: string;
  url: string;
  titel: string;
  datum: string;
  von?: string;
}

/** Neue Einträge (noch nicht gemerkt), älteste zuerst, höchstens `max`. */
export function neueEintraege(items: NeuItem[], bekannt: Set<string>, max = 5): NeuItem[] {
  return items
    .filter((i) => i && typeof i.id === "string" && /^https:\/\//.test(i.url ?? "") && !bekannt.has(i.id))
    .sort((a, b) => (a.datum < b.datum ? -1 : 1))
    .slice(-max);
}

export function clipNachricht(art: "clip" | "short", i: NeuItem): RESTPostAPIChannelMessageJSONBody {
  const titel = (i.titel || "").replace(/[*_`~|>]/g, "").slice(0, 150);
  const kopf = art === "clip" ? `🎬 **Neuer Clip:** ${titel}${i.von ? ` · geclippt von ${i.von.replace(/[*_`~|>]/g, "")}` : ""}` : `📱 **Neuer Short:** ${titel}`;
  // Ohne <> damit Discord die Vorschau (Twitch/YouTube) zeigt
  return { content: `${kopf}\n${i.url}`, allowed_mentions: { parse: [] } };
}

const BERLIN = (d: Date) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { datum: `${p.year}-${p.month}-${p.day}`, stunde: Number(p.hour), tag: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) };
};
const plusTage = (datum: string, n: number) => new Date(Date.parse(`${datum}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Für welche Woche (Montag) ist gerade der Streamplan dran? Sonntag ab 18 Uhr schon die nächste. */
export function planWoche(now = new Date()): string {
  const b = BERLIN(now);
  if (b.tag === 6 && b.stunde >= 18) return plusTage(b.datum, 1);
  return plusTage(b.datum, -b.tag);
}

export interface PlanTag {
  datum: string;
  name?: string;
  frei: boolean;
  urlaub?: boolean;
  start: string | null;
  ende: string | null;
  titel: string | null;
  details?: string | null;
}

const kurz = (datum: string) => `${datum.slice(8, 10)}.${datum.slice(5, 7)}.`;
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function streamplanNachricht(montag: string, tage: PlanTag[]): RESTPostAPIChannelMessageJSONBody {
  const zeilen = tage.slice(0, 7).map((t, i) => {
    const kopf = `**${WT[i] ?? ""} ${kurz(t.datum)}**`;
    if (t.frei) return `${kopf} · frei`;
    if (t.urlaub) return `${kopf} · Urlaub 🌴`;
    const zeit = t.start ? ` · ${t.start}${t.ende ? `–${t.ende}` : ""}` : "";
    const titel = (t.titel || "Stream").replace(/[*_`~|>]/g, "").slice(0, 120);
    return `${kopf}${zeit} · ${titel}`;
  });
  return {
    content: [`📅 **Streamplan ${kurz(montag)} – ${kurz(plusTage(montag, 6))}**`, "", ...zeilen, "", "Live auf <https://www.twitch.tv/jannikjbi> · alles auf <https://jannikjbi.de>"].join("\n").slice(0, 1900),
    allowed_mentions: { parse: [] },
  };
}

// ─── Lauf ──────────────────────────────────────────────────────

type Fetcher = (url: string) => Promise<unknown>;
const holen: Fetcher = async (url) => {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { "User-Agent": "Treffpunkt-Bot" } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};

async function lesen<T>(db: PrismaClient, key: string): Promise<T | undefined> {
  const row = await db.setting.findUnique({ where: { key } });
  return (row?.value as T | undefined) ?? undefined;
}
async function schreiben(db: PrismaClient, key: string, value: object) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

const MEILENSTEIN_KEY = "kanal:meilensteine:rund";

export async function runKanalPosts(db: PrismaClient, api: DiscordApi, opts: { now?: Date; fetcher?: Fetcher; env?: Record<string, string | undefined> } = {}) {
  const env = opts.env ?? process.env;
  if (env.KANAL_POSTS === "false") return [];
  const now = opts.now ?? new Date(), get = opts.fetcher ?? holen, K = kanaele(env), step = schritt(env), log: string[] = [];

  // 1. Meilensteine
  try {
    const stats = (await get(`${SEITE()}/api/stats`)) as { werte?: { youtubeAbos?: number; twitchFollower?: number } };
    // Eigener Schlüssel für die runden Zahlen: der alte Stand (Schritt 30) würde sonst 250 Follower nachträglich ankündigen.
    const stand = (await lesen<Partial<Record<Plattform, number>>>(db, MEILENSTEIN_KEY)) ?? {};
    const neu = { ...stand };
    for (const [p, zahl] of [["youtube", stats.werte?.youtubeAbos], ["twitch", stats.werte?.twitchFollower]] as const) {
      if (typeof zahl !== "number" || !Number.isFinite(zahl) || zahl < 0) continue;
      const r = meilensteinPost(stand[p], zahl, step);
      if (r.posten !== null) {
        await api.postMessage(K.meilensteine, meilensteinNachricht(p, r.posten, step, now));
        log.push(`Meilenstein ${p} ${r.posten}`);
      }
      neu[p] = r.merken;
    }
    await schreiben(db, MEILENSTEIN_KEY, neu);
  } catch (e) {
    log.push(`Meilensteine: ${(e as Error).message}`);
  }

  // 2. Neue Clips und Shorts
  try {
    const neuDaten = (await get(`${SEITE()}/api/neu`)) as { clips?: NeuItem[]; shorts?: NeuItem[] };
    const gemerkt = await lesen<{ ids: string[] }>(db, "kanal:clips");
    const bekannt = new Set(gemerkt?.ids ?? []);
    const alle: [("clip" | "short"), NeuItem][] = [
      ...(neuDaten.clips ?? []).map((i) => ["clip", i] as ["clip", NeuItem]),
      ...(neuDaten.shorts ?? []).map((i) => ["short", i] as ["short", NeuItem]),
    ];
    if (gemerkt) {
      for (const art of ["clip", "short"] as const) {
        for (const i of neueEintraege(alle.filter(([a]) => a === art).map(([, x]) => x), bekannt)) {
          await api.postMessage(K.clips, clipNachricht(art, i));
          bekannt.add(i.id);
          log.push(`${art} ${i.id}`);
        }
      }
    }
    for (const [, i] of alle) if (i?.id) bekannt.add(i.id);
    await schreiben(db, "kanal:clips", { ids: [...bekannt].slice(-300) });
  } catch (e) {
    log.push(`Clips: ${(e as Error).message}`);
  }

  // 3. Streamplan: EINE Nachricht, die immer aktuell gehalten wird (Sonntag ab 18 Uhr auf die neue Woche,
  //    sonst nur bearbeitet, wenn sich am Plan etwas ändert). Gelöscht? Dann neu posten.
  try {
    const woche = planWoche(now);
    const plan = (await get(`${SEITE()}/api/streamplan?ab=${woche}&tage=7`)) as { tage?: PlanTag[] };
    if (plan.tage?.length) {
      const body = streamplanNachricht(woche, plan.tage);
      const zuletzt = await lesen<{ woche?: string; messageId?: string; inhalt?: string }>(db, "kanal:streamplan");
      if (zuletzt?.messageId && zuletzt.inhalt === body.content && zuletzt.woche === woche) {
        // unverändert
      } else {
        let id = zuletzt?.messageId;
        if (id) {
          try {
            await api.editMessage(K.streamplan, id, body);
            log.push(`Streamplan ${woche} bearbeitet`);
          } catch (e) {
            const art = (e as { kind?: string }).kind;
            if (art && art !== "not_found") throw e; // nur bei „Nachricht weg“ neu posten
            id = undefined;
          }
        }
        if (!id) {
          id = await api.postMessage(K.streamplan, body);
          log.push(`Streamplan ${woche} gepostet`);
        }
        await schreiben(db, "kanal:streamplan", { woche, messageId: id, inhalt: body.content, at: now.toISOString() });
      }
    }
  } catch (e) {
    log.push(`Streamplan: ${(e as Error).message}`);
  }
  return log;
}
