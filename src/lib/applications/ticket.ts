/**
 * Support-Tickets direkt aus Discord (Panel in #ticket-erstellen → Kategorie → Fenster).
 * Legt das Portal-Konto bei Bedarf an (Discord-ID aus der signierten Interaktion), erstellt das
 * Ticket als eingereichte „Bewerbung“ der Art support (Stelle „ticket“) und verschickt dieselben
 * Benachrichtigungen wie ein im Portal abgeschicktes Formular: Bestätigung per DM (mit
 * „Zurückschreiben“), Post im Bewerbungs-Kanal, Bot-Log.
 */
import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publicEnv } from "@/lib/env";
import { kindOf } from "@/lib/kinds";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { nextPublicId } from "@/lib/applications/service";
import { ACTIVE_STATUSES } from "@/lib/applications/status";
import { buildApplicantMessage, buildLogMessage } from "@/lib/messages/embed";
import { buildTemplateVars, renderTemplate } from "@/lib/messages/placeholders";
import { enqueue } from "@/lib/discord/outbox-db";
import { botLog, channelIds, esc } from "@/lib/discord/botlog";
import { answerAction, claimCustomId } from "@/lib/discord/interactions";
import { threadName } from "@/lib/discord/threads";
import { avatarUrl, snowflakeToDate } from "@/lib/discord/snowflake";

export const TICKET_SLUG = "ticket";
/** Kategorien wie im Formular (Frage „support.category“) – Reihenfolge = Auswahl in Discord */
export const TICKET_CATEGORIES = ["❓ Frage", "🛠️ Problem auf dem Discord", "🚨 Person oder Nachricht melden", "🤝 Partnerschaft & Werbung", "💬 Sonstiges"] as const;
/** So viele Tickets darf eine Person gleichzeitig offen haben */
export const MAX_OPEN_TICKETS = 3;

export type TicketResult = { ok: true; applicationId: string; publicId: string; jobIds: string[] } | { ok: false; error: string };

export async function createTicketFromDiscord(input: {
  discord: { id: string; username: string; globalName?: string | null; avatar?: string | null };
  category: string;
  subject: string;
  details: string;
}): Promise<TicketResult> {
  const subject = input.subject.trim();
  const details = input.details.trim();
  if (subject.length < 3 || subject.length > 100) return { ok: false, error: "Der Betreff braucht 3 bis 100 Zeichen." };
  if (details.length < 10 || details.length > 2000) return { ok: false, error: "Die Beschreibung braucht 10 bis 2000 Zeichen." };
  if (!TICKET_CATEGORIES.includes(input.category as (typeof TICKET_CATEGORIES)[number])) return { ok: false, error: "Unbekannte Kategorie." };

  const settings = await getSettings();
  if (settings["maintenance.enabled"]) return { ok: false, error: settings["maintenance.message"] };

  const position = await db.position.findUnique({ where: { slug: TICKET_SLUG }, include: { type: { select: { key: true } } } });
  if (!position || position.status !== "OPEN") return { ok: false, error: "Tickets sind gerade geschlossen. Bitte versuch es später noch einmal." };
  const kind = kindOf(position.type.key);

  // Portal-Konto: gibt es das schon (Login mit Discord), sonst anlegen
  const d = input.discord;
  const user = await db.user.upsert({
    where: { discordId: d.id },
    create: { discordId: d.id, username: d.username, globalName: d.globalName ?? null, avatar: d.avatar ?? null, discordCreatedAt: snowflakeToDate(d.id), inGuild: true },
    update: { username: d.username, globalName: d.globalName ?? null, avatar: d.avatar ?? null },
  });

  const ban = await db.userBan.findFirst({ where: { subjectId: user.id, liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
  if (ban) return { ok: false, error: "Du kannst gerade keine Tickets erstellen. Bei Fragen wende dich an die Leitung." };

  const open = await db.application.count({ where: { userId: user.id, positionId: position.id, status: { in: ACTIVE_STATUSES } } });
  if (open >= MAX_OPEN_TICKETS) return { ok: false, error: `Du hast schon ${open} offene Tickets. Antworte dort oder warte, bis eins erledigt ist.` };
  const rl = await rateLimit(`ticket:${user.id}`, 5, 86_400);
  if (!rl.ok) return { ok: false, error: "Du hast heute schon viele Tickets erstellt. Bitte warte bis morgen." };

  const questions = await db.question.findMany({ where: { key: { in: ["support.category", "support.subject", "support.details"] } }, include: { section: { select: { title: true } } } });
  const q = (key: string) => questions.find((x) => x.key === key);
  const values: [string, string][] = [["support.category", input.category], ["support.subject", subject], ["support.details", details]];

  const submittedAt = new Date();
  const channels = await channelIds();
  const interactionsReady = settings["discord.claimButton"];

  const result = await db.$transaction(async (tx) => {
    const publicId = await nextPublicId(tx);
    const app = await tx.application.create({
      data: {
        userId: user.id,
        positionId: position.id,
        publicId,
        status: "SUBMITTED",
        submittedAt,
        confirmations: { privacy: true, via: "discord" } as Prisma.InputJsonValue,
        consentAt: submittedAt,
        confirmationDmStatus: "PENDING",
      },
    });
    const dashboardUrl = `${publicEnv.appUrl}/dashboard/${app.id}`;
    await tx.answer.createMany({
      data: values.flatMap(([key, value], i) => {
        const question = q(key);
        return question ? [{ applicationId: app.id, questionId: question.id, sectionTitle: question.section?.title ?? "Dein Anliegen", label: question.label, type: question.type, value, sortOrder: i }] : [];
      }),
    });
    await tx.statusChange.create({ data: { applicationId: app.id, to: "SUBMITTED", actorId: user.id } });

    // Bestätigung im Portal + per DM (mit „Zurückschreiben“, wenn Discord-Knöpfe eingerichtet sind)
    const rendered = renderTemplate(
      kind.confirmationTemplate ?? settings["messages.confirmationTemplate"],
      buildTemplateVars({ applicant: user, positionTitle: position.title, publicId, submittedAt, processingTime: "meist innerhalb eines Tages", dashboardUrl }),
    );
    const message = await tx.message.create({ data: { applicationId: app.id, direction: "SYSTEM", body: rendered.text, deliveryStatus: "PENDING" } });
    const jobIds: string[] = [];
    const dm = await enqueue(
      {
        type: "DM",
        discordUserId: user.discordId,
        purpose: "confirmation",
        message: buildApplicantMessage({ title: "Ticket erstellt", body: rendered.text, publicId, statusUrl: dashboardUrl, buttonLabel: "Im Portal ansehen", action: answerAction(app.id, interactionsReady) }),
      },
      { tx, messageId: message.id, applicationId: app.id },
    );
    jobIds.push(dm.id);

    if (channels.applications) {
      const log = await enqueue(
        {
          type: "CHANNEL_MESSAGE",
          kind: "applications",
          channelId: channels.applications,
          message: buildLogMessage({
            positionTitle: `${position.title} · ${input.category} · ${subject}`,
            applicantDiscordId: user.discordId,
            applicantName: user.globalName || user.username,
            applicantAvatarUrl: avatarUrl(user.discordId, user.avatar ?? null, 128),
            publicId,
            age: null,
            teamUrl: `${publicEnv.appUrl}/team/bewerbungen/${app.id}`,
            flags: [],
            claimCustomId: interactionsReady ? claimCustomId(app.id) : null,
            interview: false,
          }),
          ...(settings["discord.threadPerApplication"] ? { startThread: threadName(publicId, "Ticket") } : {}),
        },
        { tx, applicationId: app.id },
      );
      jobIds.push(log.id);
    }
    const logJob = await botLog(`🎫 Neues Ticket **${publicId}** (${input.category}) von ${esc(user.globalName || user.username)}: ${esc(subject)}`, {
      tx,
      applicationId: app.id,
      url: `${publicEnv.appUrl}/team/bewerbungen/${app.id}`,
    });
    if (logJob) jobIds.push(logJob);
    await tx.auditLog.create({ data: { actorId: user.id, action: "application.submit", targetType: "application", targetId: app.id, meta: { publicId, via: "discord" } } });
    return { applicationId: app.id, publicId, jobIds };
  });
  return { ok: true, ...result };
}
