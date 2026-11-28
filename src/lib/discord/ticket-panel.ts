/**
 * Panel in #ticket-erstellen (Components V2): Ticket direkt in Discord, Bewerbung und Antrag im Portal.
 *
 * Knöpfe/Fenster (custom_id):
 *  - jt:ticket            → Kategorie wählen (Auswahlmenü, nur für die Person sichtbar)
 *  - jt:ticketcat         → Auswahl getroffen → Fenster „Betreff + Beschreibung“
 *  - jt:ticketnew:<n>     → Fenster abgeschickt → Ticket im Portal (Kategorie n aus TICKET_CATEGORIES)
 *  - jt:mine              → eigene offenen Tickets, Bewerbungen und Anträge (nur für die Person sichtbar)
 * Bewerben, Anträge und Partner-Anfrage sind Link-Knöpfe ins Portal (die Formulare sind zu lang für Discord).
 * Rein (ohne Server-Abhängigkeiten), damit testbar.
 */
import type { RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10";
import { BRAND_COLOR, LOGO_URL } from "@/lib/messages/embed";

export const TICKET_BUTTON_ID = "jt:ticket";
export const TICKET_CATEGORY_ID = "jt:ticketcat";
export const TICKET_MODAL_PREFIX = "jt:ticketnew:";
export const MINE_BUTTON_ID = "jt:mine";
/** Erkennungszeichen, damit das Panel beim erneuten Posten bearbeitet statt doppelt gepostet wird */
export const PANEL_MARK = "TREFFPUNKT // SUPPORT";

export function ticketPanel(appUrl: string): RESTPostAPIChannelMessageJSONBody {
  const link = (label: string, emoji: string, path: string) => ({ type: 2 as const, style: 5 as const, label, emoji: { name: emoji }, url: `${appUrl}${path}` });
  return {
    flags: 1 << 15,
    allowed_mentions: { parse: [] },
    components: [
      {
        type: 17,
        accent_color: BRAND_COLOR,
        components: [
          {
            type: 9,
            components: [
              { type: 10, content: `-# ${PANEL_MARK}` },
              { type: 10, content: "# Wie können wir helfen?" },
              { type: 10, content: "Frage, Problem oder etwas zu melden? Mach hier ein Ticket auf – das Team antwortet dir per DM, und du kannst direkt in Discord zurückschreiben." },
            ],
            accessory: { type: 11, media: { url: LOGO_URL } },
          },
          { type: 14, divider: true, spacing: 2 },
          {
            type: 10,
            content:
              "### 🎫 Ticket\nFür Fragen, Probleme auf dem Discord, Meldungen oder Partnerschaften. Kategorie wählen, kurz beschreiben, fertig – alles direkt hier.\n" +
              "### 📝 Bewerbung\nDu willst ins Team (Cutter, Social-Media, Mod, Support …)? Das Formular ist im Portal.\n" +
              "### 📄 Antrag\nJannik soll dein Spiel, deine App oder dein Produkt vorstellen? Stell eine Anfrage im Portal.",
          },
          { type: 14, divider: true, spacing: 1 },
          {
            type: 1,
            components: [
              { type: 2, style: 1, label: "Ticket erstellen", emoji: { name: "🎫" }, custom_id: TICKET_BUTTON_ID },
              { type: 2, style: 2, label: "Meine Tickets", emoji: { name: "📬" }, custom_id: MINE_BUTTON_ID },
            ],
          },
          { type: 1, components: [link("Bewerben", "📝", "/#positionen"), link("Antrag stellen", "📄", "/antraege"), link("Partner-Anfrage", "🤝", "/positionen/partner-anfrage")] },
          { type: 10, content: "-# Antworten vom Team kommen per DM – dort kannst du mit „Zurückschreiben“ antworten. Alles steht auch im Portal. Mit dem Absenden stimmst du der Datenschutzerklärung des Portals zu." },
        ],
      },
    ],
  } as RESTPostAPIChannelMessageJSONBody;
}

/** Antwort auf „Ticket erstellen“: Kategorie wählen (nur für die Person sichtbar). */
export function categoryPicker(categories: readonly string[]) {
  return {
    type: 4,
    data: {
      flags: 64,
      content: "**Worum geht es?** Wähl eine Kategorie – danach öffnet sich ein kurzes Formular.",
      components: [
        {
          type: 1,
          components: [
            {
              type: 3,
              custom_id: TICKET_CATEGORY_ID,
              placeholder: "Kategorie wählen …",
              options: categories.map((c, i) => {
                const [emoji, ...rest] = c.split(" ");
                return { label: rest.join(" ").slice(0, 100), value: String(i), emoji: { name: emoji } };
              }),
            },
          ],
        },
      ],
    },
  };
}

/** Fenster: Betreff + Beschreibung. Kategorie steckt in der custom_id. */
export function ticketModal(categoryIndex: number, categoryLabel: string) {
  return {
    type: 9,
    data: {
      custom_id: `${TICKET_MODAL_PREFIX}${categoryIndex}`,
      title: `Ticket: ${categoryLabel.replace(/^\S+\s/, "")}`.slice(0, 45),
      components: [
        { type: 1, components: [{ type: 4, custom_id: "subject", label: "Betreff", style: 1, min_length: 3, max_length: 100, required: true, placeholder: "z. B. Meine Rolle fehlt" }] },
        {
          type: 1,
          components: [{ type: 4, custom_id: "details", label: "Beschreibung", style: 2, min_length: 10, max_length: 2000, required: true, placeholder: "Was ist passiert? Wer ist beteiligt? Links helfen uns weiter." }],
        },
      ],
    },
  };
}

export function parseTicketModal(customId: string): number | null {
  if (!customId.startsWith(TICKET_MODAL_PREFIX)) return null;
  const n = Number(customId.slice(TICKET_MODAL_PREFIX.length));
  return Number.isInteger(n) && n >= 0 ? n : null;
}
