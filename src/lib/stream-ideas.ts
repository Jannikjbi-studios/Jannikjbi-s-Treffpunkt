/**
 * Stream-Ideen aus dem Discord-Forum 🎬│stream-ideen (vom CoreMind-Bot) für /stream-ideen ordnen.
 * Rein und testbar; ohne Server-Abhängigkeiten.
 */
export interface IdeaLike {
  id: string;
  status: string;
  daumen: number;
  erstellt: number;
  geaendert: number | null;
  zu: boolean;
}

export const IDEA_STATUS_TONE: Record<string, "muted" | "info" | "warn" | "success" | "danger"> = {
  neu: "muted",
  angenommen: "info",
  geplant: "warn",
  umgesetzt: "success",
  abgelehnt: "danger",
  doppelt: "muted",
};

/**
 * - top:  noch offen (neu, angenommen, geplant) – meiste Daumen zuerst, bei Gleichstand die ältere (wie die Top-Liste in Discord)
 * - soon: angenommen oder geplant
 * - done: umgesetzt, zuletzt umgesetzte zuerst
 * - closed: abgelehnt oder doppelt
 */
export function groupIdeas<T extends IdeaLike>(ideas: T[]) {
  const top = ideas.filter((x) => !x.zu).sort((a, b) => b.daumen - a.daumen || a.erstellt - b.erstellt);
  const soon = top.filter((x) => x.status === "angenommen" || x.status === "geplant");
  const done = ideas.filter((x) => x.status === "umgesetzt").sort((a, b) => (b.geaendert ?? b.erstellt) - (a.geaendert ?? a.erstellt));
  const closed = ideas.filter((x) => x.zu && x.status !== "umgesetzt").sort((a, b) => (b.geaendert ?? b.erstellt) - (a.geaendert ?? a.erstellt));
  return { top, soon, done, closed };
}
