/**
 * Speicherort der Selbsthilfe-FAQ: Einstellung „support.faq“ (JSON-Liste, gepflegt unter Admin → Selbsthilfe).
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { KINDS } from "@/lib/kinds";
import { faqListSchema, parseFaq, type FaqEntry } from "@/lib/support/faq";

export const FAQ_KEY = "support.faq";

export async function loadFaq(db: PrismaClient): Promise<FaqEntry[]> {
  const row = await db.setting.findUnique({ where: { key: FAQ_KEY } });
  return parseFaq(row?.value);
}

export async function saveFaq(db: PrismaClient, entries: FaqEntry[]) {
  const list = faqListSchema.parse(entries);
  const value = list as unknown as Prisma.InputJsonValue;
  await db.setting.upsert({ where: { key: FAQ_KEY }, create: { key: FAQ_KEY, value }, update: { value } });
  return list;
}

/**
 * Start-Einträge – nur aus Texten, die schon im Portal bzw. beim Bot stehen (Kurzbeschreibungen der Arten,
 * Eingangsbestätigung, Voraussetzungen fürs Absenden, Forum-Anleitung der Stream-Ideen, Ideen-Seite).
 * Nur, wenn noch keine FAQ gespeichert ist; danach pflegt das Team die Liste selbst.
 */
export async function seedFaq(db: PrismaClient) {
  if (await db.setting.findUnique({ where: { key: FAQ_KEY }, select: { key: true } })) return 0;
  const minDays = await db.setting.findUnique({ where: { key: "applications.minGuildDays" } });
  const days = Number(minDays?.value ?? 7);
  const entries: FaqEntry[] = [
    {
      id: "team-bewerben",
      question: "Wie kann ich mich fürs Team bewerben?",
      answer: KINDS.team.teaser,
      keywords: "bewerbung bewerben team stelle mod moderator supporter cutter social media mitmachen",
      link: "/#positionen",
      linkLabel: "Offene Stellen",
    },
    {
      id: "bewerbung-absenden",
      question: "Warum kann ich meine Bewerbung nicht absenden?",
      answer: `Absenden geht nur mit der Rolle 👤 User (verifiziert)${days > 0 ? ` und wenn du mindestens ${days} Tage auf dem Treffpunkt-Discord bist` : ""}. Wer ⛔ Blacklist oder 🚷 Team-Sperre hat, kann sich nicht bewerben. Unter 16 bestätigst du zusätzlich das Okay deiner Eltern.`,
      keywords: "absenden abschicken geht nicht fehler verifiziert verifizieren user rolle mindestzeit gesperrt",
      link: "/dashboard",
      linkLabel: "Meine Bewerbungen",
    },
    {
      id: "stand-bewerbung",
      question: "Wo sehe ich den Stand meiner Bewerbung, Anfrage oder meines Tickets?",
      answer: "Den Stand siehst du jederzeit in deinem Dashboard. Das Team meldet sich per DM oder im Portal – antworten kannst du direkt in Discord mit „Zurückschreiben“ oder im Portal.",
      keywords: "stand status antwort wann bewerbung antrag anfrage ticket dashboard nachricht dm",
      link: "/dashboard",
      linkLabel: "Zum Dashboard",
    },
    {
      id: "partner-werden",
      question: "Wie werden wir Partner?",
      answer: KINDS.partner.teaser,
      keywords: "partner partnerschaft server kooperation zusammenarbeit werbung partnerliste",
      link: KINDS.partner.path,
      linkLabel: "Treffpunkt-Partner",
    },
    {
      id: "stream-partner",
      question: "Ich streame – können wir auf Twitch zusammenarbeiten?",
      answer: KINDS.stream.teaser,
      keywords: "stream streamer twitch raid shoutout gemeinsam collab zusammenarbeit creator",
      link: KINDS.stream.path,
      linkLabel: "Stream-Partner",
    },
    {
      id: "sponsoring",
      question: "Kann Jannik mein Spiel, meine App oder mein Produkt vorstellen?",
      answer: KINDS.promo.teaser,
      keywords: "sponsoring sponsor spiel game app produkt vorstellen firma entwickler werbung",
      link: "/antraege",
      linkLabel: "Anträge",
    },
    {
      id: "stream-idee",
      question: "Wo kann ich eine Idee für den Stream einreichen?",
      answer: "Im Discord-Forum 🎬│stream-ideen: ein Beitrag pro Idee, Titel = die Idee in ein paar Wörtern. Gibt es sie schon? Dann dort 👍 drücken statt doppelt posten. Die Ideen mit den meisten 👍 schaut sich Jannik zuerst an.",
      keywords: "idee ideen stream vorschlag wunsch video forum daumen",
      link: "/stream-ideen",
      linkLabel: "Stream-Ideen",
    },
    {
      id: "portal-fehler",
      question: "Mir fehlt etwas im Portal oder etwas funktioniert nicht – wo melde ich das?",
      answer: "Dir fehlt etwas, dich nervt etwas oder etwas funktioniert nicht? Schreib es uns unter „Ideen & Fehler“. Die Leitung liest alles und schaut, was sich einbauen lässt.",
      keywords: "portal website seite fehler bug kaputt funktioniert feedback",
      link: "/ideen?art=fehler",
      linkLabel: "Ideen & Fehler",
    },
  ];
  await saveFaq(db, entries);
  return entries.length;
}
