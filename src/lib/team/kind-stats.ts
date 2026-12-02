/**
 * Team-Statistik nach Art (Bewerbungen, Partner-Anfragen, Anträge, Tickets):
 * was gerade offen ist, wie schnell die erste Antwort kommt, wie lange es bis zum Abschluss dauert –
 * und wer wie viel bearbeitet. Testbewerbungen zählen nie.
 */
import type { ApplicationStatus, PrismaClient } from "@prisma/client";
import { KIND_KEYS, kindOf, type KindKey } from "@/lib/kinds";
import { median } from "@/lib/team/activity";

const OPEN: ApplicationStatus[] = ["SUBMITTED", "IN_REVIEW", "INTERVIEW"];
const DONE: ApplicationStatus[] = ["ACCEPTED", "REJECTED"];
const hours = (from: Date, to: Date) => Math.max(0, (to.getTime() - from.getTime()) / 3_600_000);

export interface KindRow {
  kind: KindKey;
  /** jetzt offen (unabhängig vom Zeitraum) */
  open: number;
  /** davon noch ohne Antwort vom Team */
  openNoReply: number;
  /** ältestes offenes – seit Stunden */
  oldestOpenHours: number | null;
  /** im Zeitraum eingegangen */
  received: number;
  /** im Zeitraum eingegangen und abgeschlossen (angenommen/abgelehnt) */
  closed: number;
  /** Median Eingang → erste Nachricht vom Team (Stunden) */
  firstReplyHours: number | null;
  /** Median Eingang → Abschluss (Stunden) */
  closeHours: number | null;
}

export interface StatApp {
  kind: KindKey;
  status: ApplicationStatus;
  submittedAt: Date | null;
  decidedAt: Date | null;
  firstReplyAt: Date | null;
}

/** Zahlen pro Art (rein, für Tests). `open` = alle offenen, `inRange` = im Zeitraum eingegangene. */
export function kindRows(open: StatApp[], inRange: StatApp[], now = new Date()): KindRow[] {
  return KIND_KEYS.map((kind) => {
    const o = open.filter((a) => a.kind === kind);
    const r = inRange.filter((a) => a.kind === kind);
    const oldest = o.reduce<Date | null>((m, a) => (a.submittedAt && (!m || a.submittedAt < m) ? a.submittedAt : m), null);
    return {
      kind,
      open: o.length,
      openNoReply: o.filter((a) => !a.firstReplyAt).length,
      oldestOpenHours: oldest ? hours(oldest, now) : null,
      received: r.length,
      closed: r.filter((a) => DONE.includes(a.status)).length,
      firstReplyHours: median(r.filter((a) => a.submittedAt && a.firstReplyAt).map((a) => hours(a.submittedAt!, a.firstReplyAt!))),
      closeHours: median(r.filter((a) => a.submittedAt && a.decidedAt && DONE.includes(a.status)).map((a) => hours(a.submittedAt!, a.decidedAt!))),
    };
  });
}

export interface WorkRow {
  userId: string;
  name: string;
  /** pro Art: Antworten an Bewerber/Antragsteller und Abschlüsse (angenommen/abgelehnt) */
  byKind: Record<KindKey, { replies: number; closed: number }>;
  replies: number;
  closed: number;
}

/** Wer wie viel bearbeitet – pro Person und Art (rein, für Tests). Nur Personen aus `names` (Team). */
export function workRows(names: Map<string, string>, replies: { userId: string | null; kind: KindKey }[], decisions: { userId: string | null; kind: KindKey }[]): WorkRow[] {
  const rows = new Map<string, WorkRow>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { userId: id, name: names.get(id) ?? "Unbekannt", byKind: Object.fromEntries(KIND_KEYS.map((k) => [k, { replies: 0, closed: 0 }])) as WorkRow["byKind"], replies: 0, closed: 0 };
      rows.set(id, r);
    }
    return r;
  };
  for (const e of replies) {
    if (!e.userId || !names.has(e.userId)) continue;
    const r = row(e.userId);
    r.byKind[e.kind].replies++;
    r.replies++;
  }
  for (const e of decisions) {
    if (!e.userId || !names.has(e.userId)) continue;
    const r = row(e.userId);
    r.byKind[e.kind].closed++;
    r.closed++;
  }
  return [...rows.values()].sort((a, b) => b.replies + b.closed - (a.replies + a.closed) || a.name.localeCompare(b.name));
}

export async function loadKindStats(db: PrismaClient, since: Date | null, opts: { withPeople: boolean }) {
  const positions = await db.position.findMany({ select: { id: true, type: { select: { key: true } } } });
  const kindOfPos = new Map(positions.map((p) => [p.id, kindOf(p.type.key).key]));
  const firstReply = { where: { direction: "TEAM_TO_APPLICANT" as const }, orderBy: { createdAt: "asc" as const }, take: 1, select: { createdAt: true } };
  const select = { positionId: true, status: true, submittedAt: true, decidedAt: true, messages: firstReply };
  const at = since ? { createdAt: { gte: since } } : {};
  const [openApps, rangeApps] = await Promise.all([
    db.application.findMany({ where: { status: { in: OPEN }, isTest: { not: true } }, select, take: 5_000 }),
    db.application.findMany({
      where: { status: { not: "DRAFT" }, isTest: { not: true }, submittedAt: since ? { gte: since } : { not: null } },
      select,
      orderBy: { submittedAt: "desc" },
      take: 5_000,
    }),
  ]);
  const toStat = (a: (typeof openApps)[number]): StatApp => ({
    kind: kindOfPos.get(a.positionId) ?? "team",
    status: a.status,
    submittedAt: a.submittedAt,
    decidedAt: a.decidedAt,
    firstReplyAt: a.messages[0]?.createdAt ?? null,
  });
  const kinds = kindRows(openApps.map(toStat), rangeApps.map(toStat));
  if (!opts.withPeople) return { kinds, people: null };

  const [msgs, decisions] = await Promise.all([
    db.message.findMany({ where: { direction: "TEAM_TO_APPLICANT", authorId: { not: null }, application: { isTest: { not: true } }, ...at }, select: { authorId: true, application: { select: { positionId: true } } }, take: 20_000 }),
    db.statusChange.findMany({ where: { to: { in: DONE }, actorId: { not: null }, application: { isTest: { not: true } }, ...at }, select: { actorId: true, application: { select: { positionId: true } } }, take: 20_000 }),
  ]);
  const ids = [...new Set([...msgs.map((m) => m.authorId), ...decisions.map((d) => d.actorId)].filter((x): x is string => !!x))];
  const users = await db.user.findMany({ where: { id: { in: ids }, OR: [{ isTeam: true }, { isAdmin: true }] }, select: { id: true, globalName: true, username: true } });
  const people = workRows(
    new Map(users.map((u) => [u.id, u.globalName || u.username])),
    msgs.map((m) => ({ userId: m.authorId, kind: kindOfPos.get(m.application.positionId) ?? "team" })),
    decisions.map((d) => ({ userId: d.actorId, kind: kindOfPos.get(d.application.positionId) ?? "team" })),
  );
  return { kinds, people };
}
