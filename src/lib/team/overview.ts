/**
 * Team-Übersicht für jannikjbi.de (Admin → Team): was das Team im Treffpunkt abarbeiten muss –
 * nur Zahlen, keine Namen oder Inhalte. Abgerufen über GET /api/team-uebersicht mit Bearer-Token.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { ApplicationStatus, PrismaClient } from "@prisma/client";
import { KIND_KEYS, kindOf, type KindKey } from "@/lib/kinds";

const OPEN: ApplicationStatus[] = ["SUBMITTED", "IN_REVIEW", "INTERVIEW"];
/** Ab hier gilt ein Punkt als dringend */
export const URGENT_MS = 48 * 3_600_000;

const NAMES: Record<KindKey, string> = { team: "Bewerbungen", partner: "Partner-Anfragen", stream: "Stream-Partner-Anfragen", promo: "Anträge", support: "Tickets" };

export interface OverviewPoint {
  label: string;
  anzahl: number;
  href: string;
  aeltestesSeit: string | null;
  dringend: boolean;
}

export interface OverviewApp {
  kind: KindKey;
  submittedAt: Date | null;
  /** schon eine Nachricht vom Team an den Antragsteller? */
  replied: boolean;
}

/** Token zeitkonstant vergleichen (über Hashes, damit auch die Länge nichts verrät). Ohne Token in der Env: nie. */
export function tokenMatches(header: string | null, expected: string | undefined): boolean {
  if (!expected || !header) return false;
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!m) return false;
  const a = createHash("sha256").update(m[1]).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function point(label: string, dates: (Date | null)[], href: string, now: Date): OverviewPoint {
  const oldest = dates.reduce<Date | null>((m, d) => (d && (!m || d < m) ? d : m), null);
  return {
    label,
    anzahl: dates.length,
    href,
    aeltestesSeit: oldest ? oldest.toISOString() : null,
    dringend: !!oldest && now.getTime() - oldest.getTime() > URGENT_MS,
  };
}

/** Punkte pro Art: offen und davon noch ohne Antwort; dazu ungelesene Antworten von Antragstellern (rein, für Tests). */
export function overviewPoints(apps: OverviewApp[], unreadReplies: Date[], baseUrl: string, now = new Date()): OverviewPoint[] {
  const list = (query: string) => `${baseUrl}/team/bewerbungen?${query}`;
  const open = "status=SUBMITTED&status=IN_REVIEW&status=INTERVIEW";
  const points: OverviewPoint[] = [];
  for (const kind of KIND_KEYS) {
    const mine = apps.filter((a) => a.kind === kind);
    points.push(point(`Offene ${NAMES[kind]}`, mine.map((a) => a.submittedAt), list(`art=${kind}&${open}`), now));
    points.push(point(`${NAMES[kind]} ohne Antwort`, mine.filter((a) => !a.replied).map((a) => a.submittedAt), list(`art=${kind}&${open}&sort=alt`), now));
  }
  points.push(point("Ungelesene Antworten von Antragstellern", unreadReplies, list("flag=antwort"), now));
  return points;
}

export async function loadOverview(db: PrismaClient, baseUrl: string, now = new Date()) {
  const [apps, unread] = await Promise.all([
    db.application.findMany({
      where: { status: { in: OPEN }, isTest: { not: true } },
      select: {
        submittedAt: true,
        position: { select: { type: { select: { key: true } } } },
        messages: { where: { direction: "TEAM_TO_APPLICANT" }, take: 1, select: { id: true } },
      },
      take: 5_000,
    }),
    db.message.findMany({
      where: { direction: "APPLICANT_TO_TEAM", readAt: null, application: { isTest: { not: true }, status: { not: "DRAFT" } } },
      select: { createdAt: true },
      take: 5_000,
    }),
  ]);
  return {
    portal: "Treffpunkt",
    url: baseUrl,
    stand: now.toISOString(),
    punkte: overviewPoints(
      apps.map((a) => ({ kind: kindOf(a.position.type.key).key, submittedAt: a.submittedAt, replied: a.messages.length > 0 })),
      unread.map((m) => m.createdAt),
      baseUrl,
      now,
    ),
  };
}
