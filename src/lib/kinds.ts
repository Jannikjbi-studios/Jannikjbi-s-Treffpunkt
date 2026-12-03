/**
 * Bewerbungsarten. Jannikjbi's Treffpunkt hat nur eine: Team-Bewerbungen
 * (Cutter, Social-Media, Stream-Mod, Moderator, Supporter …). Jede Art ist ein
 * ApplicationType (key) mit eigenen Stellen, Abschnitten und Fragen. Hier steht,
 * was pro Art dazugehört – ohne Server-Abhängigkeiten (auch im Browser nutzbar).
 *
 *  - team:    Formular → Gespräch → Annahme, danach Einarbeitung/Probezeit/Pate
 *  - partner: Treffpunkt-Partner (Discord-Server, Creator, Marke) → Team antwortet, kein Gespräch, keine Team-Rollen;
 *             nach der Zusage trägt der Bot den Server in die Treffpunkt-Partnerliste ein
 *  - stream:  Stream-Partner (Twitch) – Streamer/Creator wollen mit Jannik auf Twitch zusammenarbeiten
 *             (gemeinsame Streams, Raids, Shoutouts …). Eigenständig, KEIN Eintrag in die Partnerliste
 *  - promo:   Anträge (z. B. Sponsoring-Anfrage: Jannik soll ein Spiel, eine App oder ein Produkt vorstellen) –
 *             beliebig viele, wie Stellen unter /antraege/<slug>, kein Gespräch, keine Rollen
 *  - support: Support-Tickets (Frage, Problem, Meldung) – im Portal unter /positionen/ticket oder direkt
 *             aus Discord (Panel in #ticket-erstellen, Fenster statt Formular), kein Gespräch, keine Rollen
 *
 * Weitere Arten lassen sich hier ergänzen (eigener Key, Stellen im Formularbaukasten).
 */
export type KindKey = "team" | "partner" | "stream" | "promo" | "support";

export type ConfirmationKey = "voice" | "rules" | "unpaid" | "truth" | "privacy" | "parents";

/** Unter diesem Alter braucht die Einwilligung das Okay der Eltern (Art. 8 DSGVO, Deutschland: 16). */
export const PARENTAL_CONSENT_AGE = 16;

export interface KindConfig {
  key: KindKey;
  /** Kurzname, z. B. für Filter und Abzeichen */
  label: string;
  /** „Team-Bewerbung“ … */
  noun: string;
  /** Gibt es die Phase „Gespräch“? */
  interview: boolean;
  /** Einarbeitung, Probezeit, Pate, Team-Verzeichnis, Begrüßung im Teamchat, Zusatzrollen/Präfix */
  teamFeatures: boolean;
  /** Bestätigungen vor dem Absenden */
  confirmations: ConfirmationKey[];
  /** Fragt das Formular nach dem Alter (Mindestalter)? Bei Stream-Partnern nicht – das ist keine Bewerbung. */
  askAge: boolean;
  /** Status-Hinweis nach der Annahme (Bewerber-Dashboard) */
  acceptedHint: string;
  /** Kurzbeschreibung für Startseite und Übersicht */
  teaser: string;
  /** Öffentliche Seite (Kurz-Link) */
  path: string;
  /** Eigene Eingangsbestätigung (DM + Portal); ohne Angabe: Text aus dem Admin-Bereich */
  confirmationTemplate?: string;
  /** Text für den Start-Knopf auf der Seite der Stelle */
  applyLabel: string;
  /** „Du bewirbst dich als“ … (Einleitung im Formular) */
  formIntro: string;
  /** Mehrzahl, kurz: „Bewerbungen“, „Anfragen“, „Anträge“ (z. B. „Anträge offen“) */
  plural: string;
}

export const KINDS: Record<KindKey, KindConfig> = {
  team: {
    key: "team",
    label: "Team",
    noun: "Team-Bewerbung",
    interview: true,
    askAge: true,
    teamFeatures: true,
    confirmations: ["voice", "rules", "unpaid", "truth", "privacy"],
    acceptedHint: "Willkommen im Team! Alles Weitere bekommst du per Nachricht.",
    teaser:
      "Cutter, Social-Media, Stream-Mod, Moderation und Support – hilf mit, dass Content und Community laufen. Ehrenamtlich, mit kurzem Gespräch auf Discord.",
    path: "/#positionen",
    applyLabel: "Jetzt bewerben",
    formIntro: "Du bewirbst dich als",
    plural: "Bewerbungen",
  },
  partner: {
    key: "partner",
    label: "Partner",
    noun: "Partner-Anfrage",
    interview: false,
    askAge: true,
    teamFeatures: false,
    confirmations: ["truth", "privacy"],
    acceptedHint: "Wir machen das zusammen! Alles Weitere besprechen wir per Nachricht.",
    teaser: "Du hast einen Discord-Server, eine Community oder eine Marke, die zum Treffpunkt passt? Stell eine Partner-Anfrage – das Team meldet sich.",
    path: "/antraege/partner",
    applyLabel: "Anfrage stellen",
    formIntro: "Deine",
    plural: "Anfragen",
    confirmationTemplate: `Moin {name},

danke für deine Partner-Anfrage an Jannikjbi's Treffpunkt – sie ist am {datum} bei uns eingegangen.

**Anfrage-ID:** {bewerbungs_id}

Unser Team schaut sich deine Idee in Ruhe an und meldet sich hier per DM oder im Portal – {bearbeitungszeit}. Den Stand siehst du jederzeit in deinem Dashboard.

Moin, dein Team von Jannikjbi's Treffpunkt`,
  },
  stream: {
    key: "stream",
    label: "Stream",
    noun: "Stream-Partner-Anfrage",
    interview: false,
    askAge: false,
    teamFeatures: false,
    confirmations: ["truth", "privacy"],
    acceptedHint: "Jannik ist dabei! Wie ihr zusammenarbeitet, besprecht ihr per Nachricht.",
    teaser: "Du streamst und willst mit Jannik auf Twitch zusammenarbeiten – gemeinsame Streams, Raids, Shoutouts oder eine eigene Idee? Stell eine Anfrage.",
    path: "/antraege/stream-partner",
    applyLabel: "Anfrage stellen",
    formIntro: "Deine",
    plural: "Anfragen",
    confirmationTemplate: `Moin {name}! 👋

danke für deine Stream-Partner-Anfrage – sie ist am {datum} angekommen.

**Anfrage-ID:** {bewerbungs_id}

Jannik und das Team schauen sich deinen Kanal und deine Idee in Ruhe an und melden sich hier per DM oder im Portal – {bearbeitungszeit}. Den Stand siehst du jederzeit in deinem Dashboard.

Bis bald auf Twitch – Jannik & das Team vom Treffpunkt`,
  },
  promo: {
    key: "promo",
    label: "Antrag",
    noun: "Antrag",
    interview: false,
    askAge: true,
    teamFeatures: false,
    confirmations: ["truth", "privacy"],
    acceptedHint: "Jannik ist dabei! Die Details besprechen wir per Nachricht.",
    teaser: "Du möchtest, dass Jannik dein Spiel, deine App oder dein Produkt vorstellt? Stell eine Sponsoring-Anfrage – Jannik schaut sich jede an.",
    path: "/antraege",
    applyLabel: "Antrag stellen",
    formIntro: "Dein",
    plural: "Anträge",
    confirmationTemplate: `Moin {name}! 👋

deine Anfrage „{position}“ ist am {datum} angekommen – danke, dass du an Jannik gedacht hast.

**Antrags-ID:** {bewerbungs_id}

Jannik schaut sich jede Anfrage persönlich an und meldet sich hier per DM oder im Portal – {bearbeitungszeit}. Den Stand siehst du jederzeit in deinem Dashboard.

Bis bald – Jannik & das Team vom Treffpunkt`,
  },
  support: {
    key: "support",
    label: "Ticket",
    noun: "Support-Ticket",
    interview: false,
    askAge: true,
    teamFeatures: false,
    confirmations: ["privacy"],
    acceptedHint: "Erledigt! Wenn noch etwas ist, mach einfach ein neues Ticket auf.",
    teaser: "Frage, Problem oder etwas zu melden? Mach ein Ticket auf – im Portal oder direkt in Discord in #ticket-erstellen.",
    path: "/positionen/ticket",
    applyLabel: "Ticket öffnen",
    formIntro: "Dein",
    plural: "Tickets",
    confirmationTemplate: `Moin {name}! 👋

  dein Ticket ist am {datum} bei uns angekommen.

  **Ticket-ID:** {bewerbungs_id}

  Das Team schaut es sich an und meldet sich hier per DM – {bearbeitungszeit}. Antworten kannst du direkt in Discord mit „Zurückschreiben“ oder im Portal.

  Dein Team von Jannikjbi's Treffpunkt`,
  },
};

export const KIND_KEYS = Object.keys(KINDS) as KindKey[];

/** Konfiguration zu einem ApplicationType-Key (unbekannt → wie Team). */
export function kindOf(key: string | null | undefined): KindConfig {
  return KINDS[(key ?? "team") as KindKey] ?? KINDS.team;
}

/** Feste Stellen einzelner Arten (Art mit genau einer „Stelle“). */
export const KIND_POSITION_SLUG: Partial<Record<KindKey, string>> = { partner: "partner-anfrage", stream: "stream-partner", support: "ticket" };

/** Arten, die öffentlich unter „Anträge“ laufen (/antraege/…): Sponsoring-Anfragen und beide Partnerschaften. */
export const REQUEST_KINDS: readonly KindKey[] = ["promo", "partner", "stream"];

/** Öffentliche Seite einer Stelle bzw. eines Antrags (Anträge und Partner-Anfragen liegen unter /antraege/…). */
export function positionHref(slug: string, kindKey: string | null | undefined): string {
  const kind = kindOf(kindKey);
  if (KIND_POSITION_SLUG[kind.key] === slug && kind.key !== "support") return kind.path;
  return REQUEST_KINDS.includes(kind.key) ? `/antraege/${slug}` : `/positionen/${slug}`;
}
