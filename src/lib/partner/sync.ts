/**
 * Partner-Anfrage angenommen → Eintrag beim CoreMind-Bot (wie `/partner hinzufuegen` in Discord):
 * Server per Einladung, Antragsteller als Ansprechpartner, Stufe aus dem Portal, Rolle und Partnerliste macht der Bot.
 * Creator-Anfragen ohne Server landen als Creator-Partner in der Liste.
 *
 * Ablauf: Annahme (lib/team/service.ts) → Zeile in PartnerSync auf „pending“ → direkt nach der Aktion versuchen,
 * sonst holt der Worker es nach (Wiederholung mit Pause, nach 6 Versuchen „failed“ + Hinweis im Bot-Log).
 * Im Team-Bereich (Detailseite der Anfrage) lassen sich Stufe ändern und der Eintrag neu anstoßen.
 *
 * Ohne `server-only`: läuft auch im Worker.
 */
import type { PrismaClient } from "@prisma/client";
import { CoremindError, addCreatorPartner, addServerPartner, coremindConfigured, isPartnerTier, type PartnerTier } from "@/lib/coremind";
import { creatorLinks, partnerAnswers, partnerInvite, suggestedTier, type PartnerAnswers } from "@/lib/partner/invite";

export const SYNC_STATUS_LABEL: Record<string, string> = {
  open: "Wird nach der Zusage eingetragen",
  pending: "Wird gerade eingetragen …",
  done: "In der Partnerliste",
  failed: "Eintragen fehlgeschlagen",
  skipped: "Nicht eingetragen",
};

const MAX_ATTEMPTS = 6;
/** 1 min, 5 min, 15 min, 1 h, 3 h */
export function retryDelayMs(attempt: number) {
  const steps = [60_000, 300_000, 900_000, 3_600_000, 10_800_000];
  return steps[Math.min(Math.max(attempt - 1, 0), steps.length - 1)];
}

async function loadApp(db: PrismaClient, applicationId: string) {
  const app = await db.application.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      publicId: true,
      status: true,
      isTest: true,
      user: { select: { discordId: true, globalName: true, username: true } },
      position: { select: { type: { select: { key: true } } } },
      answers: { select: { value: true, questionId: true } },
    },
  });
  if (!app) return null;
  // Antworten hängen nur über die Frage-ID an ihrem Key
  const ids = app.answers.map((a) => a.questionId).filter((x): x is string => !!x);
  const keys = new Map((await db.question.findMany({ where: { id: { in: ids } }, select: { id: true, key: true } })).map((q) => [q.id, q.key]));
  return { ...app, partner: partnerAnswers(app.answers.map((a) => ({ key: a.questionId ? keys.get(a.questionId) : null, value: a.value }))) };
}

/** Zeile anlegen (falls noch nicht da) – mit vorgeschlagener Stufe aus den Antworten. */
export async function ensurePartnerSync(db: PrismaClient, applicationId: string) {
  const existing = await db.partnerSync.findUnique({ where: { applicationId } });
  if (existing) return existing;
  const app = await loadApp(db, applicationId);
  if (!app || app.position.type.key !== "partner") return null;
  return db.partnerSync.upsert({ where: { applicationId }, create: { applicationId, tier: suggestedTier(app.partner) }, update: {} });
}

/** Nach der Annahme (oder per Knopf): eintragen lassen. */
export async function queuePartnerSync(db: PrismaClient, applicationId: string) {
  const row = await ensurePartnerSync(db, applicationId);
  if (!row) return null;
  return db.partnerSync.update({ where: { applicationId }, data: { status: "pending", attempts: 0, nextAttemptAt: new Date(), lastError: null } });
}

export async function setPartnerTier(db: PrismaClient, applicationId: string, tier: PartnerTier) {
  if (!isPartnerTier(tier)) throw new Error("Unbekannte Stufe");
  const row = await ensurePartnerSync(db, applicationId);
  if (!row) return null;
  return db.partnerSync.update({ where: { applicationId }, data: { tier } });
}

/** Was beim Bot eingetragen würde (für die Anzeige im Team-Bereich). */
export function partnerPlan(a: PartnerAnswers, tier: string) {
  if (tier === "creator") {
    const links = creatorLinks(a);
    return links.length ? { kind: "creator" as const, links } : { kind: "none" as const, reason: "Kein Kanal-Link in der Anfrage – Creator bitte in Discord mit /partner creator eintragen." };
  }
  const invite = partnerInvite(a);
  return invite
    ? { kind: "server" as const, invite }
    : { kind: "none" as const, reason: "Kein Discord-Einladungslink in der Anfrage – bitte in Discord mit /partner hinzufuegen eintragen oder Stufe „Creator“ wählen." };
}

type Log = (m: string, tone?: "default" | "warn") => Promise<unknown>;
const defaultLog: Log = async (m, tone) => {
  const { botLog } = await import("@/lib/discord/botlog");
  return botLog(m, { tone }).catch(() => null);
};

/**
 * Einen Eintrag jetzt versuchen. Nimmt die Zeile nur, wenn sie fällig ist (gegen doppelte Läufe aus
 * Portal und Worker). Gibt den neuen Status zurück oder null, wenn nichts zu tun war.
 */
export async function runPartnerSync(db: PrismaClient, applicationId: string, opts: { log?: Log; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const log = opts.log ?? defaultLog;
  // Zeile „reservieren“: in 3 Minuten wieder fällig, falls dieser Lauf abbricht
  const claim = await db.partnerSync.updateMany({
    where: { applicationId, status: "pending", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
    data: { nextAttemptAt: new Date(now.getTime() + 180_000), attempts: { increment: 1 } },
  });
  if (claim.count !== 1) return null;
  const row = await db.partnerSync.findUniqueOrThrow({ where: { applicationId } });
  const app = await loadApp(db, applicationId);
  const finish = (data: { status: string; lastError?: string | null; guildId?: string | null; name?: string | null; syncedAt?: Date | null; nextAttemptAt?: Date | null }) =>
    db.partnerSync.update({ where: { applicationId }, data: { nextAttemptAt: null, ...data } });

  if (!app || app.status !== "ACCEPTED") return (await finish({ status: "open", lastError: null })).status;
  if (app.isTest) return (await finish({ status: "skipped", lastError: "Testbewerbung – nichts eingetragen." })).status;
  if (!coremindConfigured()) return (await finish({ status: "failed", lastError: "Der Bot ist nicht verbunden (COREMIND_API_URL/COREMIND_API_SECRET fehlen)." })).status;

  const plan = partnerPlan(app.partner, row.tier);
  if (plan.kind === "none") {
    await log(`🤝 **${app.publicId}**: Partner nicht automatisch eingetragen – ${plan.reason}`, "warn");
    return (await finish({ status: "skipped", lastError: plan.reason })).status;
  }
  try {
    if (plan.kind === "server") {
      const r = await addServerPartner({ einladung: plan.invite, kontakt: [app.user.discordId], stufe: row.tier as Exclude<PartnerTier, "creator"> });
      await log(`🤝 **${app.publicId}**: **${r.name}** ist ${r.neu ? "jetzt in der Partnerliste" : "in der Partnerliste aktualisiert"} – Ansprechpartner <@${app.user.discordId}>, Rolle vergeben.`);
      return (await finish({ status: "done", lastError: null, guildId: r.guildId, name: r.name, syncedAt: new Date() })).status;
    }
    const r = await addCreatorPartner({ userId: app.user.discordId, links: plan.links, name: app.partner.name || app.user.globalName || app.user.username });
    await log(`🎬 **${app.publicId}**: **${r.name}** ist ${r.neu ? "jetzt Creator-Partner" : "als Creator aktualisiert"}.`);
    return (await finish({ status: "done", lastError: null, guildId: null, name: r.name, syncedAt: new Date() })).status;
  } catch (e) {
    const err = e instanceof CoremindError ? e : new CoremindError(e instanceof Error ? e.message : String(e), 0);
    const attempts = row.attempts;
    if (err.retryable && attempts < MAX_ATTEMPTS) {
      return (await finish({ status: "pending", lastError: err.message, nextAttemptAt: new Date(Date.now() + retryDelayMs(attempts)) })).status;
    }
    await log(`⚠️ **${app.publicId}**: Partner konnte nicht in die Partnerliste – ${err.message}`, "warn");
    return (await finish({ status: "failed", lastError: err.message })).status;
  }
}

/** Für den Worker: fällige Einträge nachholen. */
export async function runDuePartnerSyncs(db: PrismaClient, limit = 5) {
  const due = await db.partnerSync.findMany({
    where: { status: "pending", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { applicationId: true },
  });
  let n = 0;
  for (const d of due) if ((await runPartnerSync(db, d.applicationId).catch((e) => console.error("[partner-sync]", e))) !== null) n++;
  return n;
}

/** Daten für den Kasten „Partnerliste“ auf der Detailseite. */
export async function loadPartnerPanel(db: PrismaClient, applicationId: string) {
  const app = await loadApp(db, applicationId);
  if (!app || app.position.type.key !== "partner") return null;
  const row = await db.partnerSync.findUnique({ where: { applicationId } });
  const tier = row?.tier ?? suggestedTier(app.partner);
  return {
    tier,
    status: row?.status ?? "open",
    lastError: row?.lastError ?? null,
    name: row?.name ?? null,
    syncedAt: row?.syncedAt?.toISOString() ?? null,
    plan: partnerPlan(app.partner, tier),
    serverType: app.partner.type,
    connected: coremindConfigured(),
  };
}
