/**
 * Selbsthilfe vor dem Ticket: kleine FAQ-Liste (Admin → Selbsthilfe), die beim Ticket-Schreiben passende
 * Antworten vorschlägt. Es wird nichts erfunden – vorgeschlagen werden nur Einträge, die das Team gepflegt hat.
 * Rein und testbar (auch im Browser: die Suche läuft beim Tippen ohne Server).
 */
import { z } from "zod";

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  /** Zusätzliche Suchwörter, z. B. „rolle, verifizieren, user“ */
  keywords: string;
  /** Optional: weiterführende Seite (Portal-Pfad oder https-Link) */
  link: string | null;
  linkLabel: string | null;
}

export const MAX_FAQ = 60;

export const faqEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  question: z.string().trim().min(5, "Frage zu kurz").max(160),
  answer: z.string().trim().min(10, "Antwort zu kurz").max(1500),
  keywords: z.string().trim().max(300).default(""),
  link: z
    .string()
    .trim()
    .max(300)
    .refine((x) => x === "" || x.startsWith("/") || /^https:\/\//.test(x), "Link muss mit / oder https:// beginnen")
    .transform((x) => x || null)
    .nullable()
    .default(null),
  linkLabel: z
    .string()
    .trim()
    .max(60)
    .transform((x) => x || null)
    .nullable()
    .default(null),
});
export const faqListSchema = z.array(faqEntrySchema).max(MAX_FAQ);

/** Gespeicherte Liste lesen (kaputte Einträge fallen weg). */
export function parseFaq(raw: unknown): FaqEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FaqEntry[] = [];
  for (const x of raw) {
    const p = faqEntrySchema.safeParse(x);
    if (p.success) out.push(p.data);
  }
  return out.slice(0, MAX_FAQ);
}

// Häufige Füllwörter, die nichts über das Thema sagen
const STOP = new Set(
  (
    "aber alle allem als also auch auf aus bei bin bis bitte bist da dann das dass dem den der des die dies diese dieser doch dort du durch ein eine einem einen einer es etwas für gibt hab habe haben hallo hat hey hi ich ihr im in ist ja jemand kann kannst kein keine man mein meine meinem meinen mich mir mit moin muss nach nicht noch nur ob oder ohne schon sein sich sie sind so team über um und uns unser von vor war warum was weil wenn wer wie wieso wir wird wo zu zum zur frage problem sonstiges hilfe danke gerade immer mal mehr sehr viel"
  ).split(" "),
);

/** Wörter (klein, ohne Akzente, ß → ss), Füllwörter und sehr kurze Wörter fallen weg. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Gleicher Wortstamm (grob): gleiche ersten 5 Buchstaben bzw. das ganze kürzere Wort. */
function similar(a: string, b: string) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 4) return false;
  const k = Math.min(5, n);
  return a.slice(0, k) === b.slice(0, k);
}

/**
 * Punkte für einen Eintrag: Treffer in Frage und Suchwörtern zählen doppelt, in der Antwort einfach.
 * Jedes Wort der Eingabe zählt höchstens einmal.
 */
export function scoreFaq(entry: FaqEntry, text: string): number {
  const input = [...new Set(words(text))];
  if (!input.length) return 0;
  const strong = words(`${entry.question} ${entry.keywords}`);
  const weak = words(entry.answer);
  let score = 0;
  for (const w of input) {
    if (strong.some((x) => similar(w, x))) score += 2;
    else if (weak.some((x) => similar(w, x))) score += 1;
  }
  return score;
}

/** Passende Einträge zu einem Text, beste zuerst. Mindestens ein starker Treffer (Frage/Suchwort) nötig. */
export function matchFaq(entries: FaqEntry[], text: string, limit = 3): FaqEntry[] {
  return entries
    .map((e, i) => ({ e, i, s: scoreFaq(e, text) }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.e);
}

/** Kurze ID aus der Frage (für neue Einträge). */
export function faqId(question: string, taken: Set<string>) {
  const base =
    question
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "eintrag";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
