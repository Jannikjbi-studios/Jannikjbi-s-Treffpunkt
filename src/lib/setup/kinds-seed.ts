/**
 * Startinhalte für weitere Bewerbungsarten neben „Team“: Bewerbungsart,
 * eine „Stelle“ je Art (Partner-Anfrage startet geschlossen, Sponsoring-Anfrage offen),
 * Abschnitte mit Fragen und passende Nachrichtenbausteine.
 */
import type { PositionStatus, TemplateCategory } from "@prisma/client";
import type { SeedSection } from "@/lib/setup/questions";
import type { KindKey } from "@/lib/kinds";

export interface KindSeed {
  type: { key: KindKey; name: string; description: string };
  position: {
    slug: string;
    title: string;
    tagline: string;
    description: string;
    icon: string;
    status: PositionStatus;
    cooldownDays: number;
    tasks: string[];
    requirements: string[];
    sections: SeedSection[];
    /** Nur diese Discord-Rollen (und Admins) sehen die Anträge – leer = ganzes Team */
    teamRoleIds?: string[];
  };
  templates: { category: TemplateCategory; title: string; body: string }[];
}

/**
 * Einladungslink für die Partnerliste: Nach der Zusage trägt der CoreMind-Bot den Server damit ein
 * (Stufe, Ansprechpartner = Antragsteller, Rolle). Pflicht bei „Discord-Server“ (lib/applications/form.ts).
 */
export const PARTNER_INVITE_QUESTION: SeedSection["questions"][number] = {
  key: "partner.invite",
  label: "Dauerhafter Einladungslink zu eurem Discord-Server",
  type: "URL",
  required: false,
  placeholder: "https://discord.gg/…",
  helpText: "Nur bei Discord-Servern – dort Pflicht. Bitte eine Einladung ohne Ablaufdatum: Damit tragen wir euch nach der Zusage automatisch in unsere Partnerliste ein.",
};

/**
 * Texte der Treffpunkt-Partner-Anfrage. Seit 12/2026 klar getrennt von der Stream-Partner-Anfrage (Twitch):
 * Treffpunkt-Partner = Discord-Server & Community (Partnerliste), Stream-Partner = Zusammenarbeit mit Jannik auf Twitch.
 * `legacy` = bis dahin ausgelieferte Fassung – nur die wird per Migration ersetzt (vom Team geänderte Texte bleiben).
 */
export const PARTNER_TEXT = {
  typeName: "Treffpunkt-Partner",
  title: "Treffpunkt-Partner",
  tagline: "Für Discord-Server, Communitys und Marken: Werdet Partner vom Treffpunkt.",
  description:
    "Ihr habt einen Discord-Server, eine Community oder eine Marke, die zu Jannikjbi's Treffpunkt passt? Erzählt uns, wer ihr seid und was ihr vorhabt. Das Team schaut sich jede Anfrage an und meldet sich – Discord-Server tragen wir nach der Zusage in unsere Partnerliste ein. Du streamst und willst mit Jannik auf Twitch zusammenarbeiten? Dafür gibt es die Stream-Partner-Anfrage.",
  legacy: {
    typeName: "Partner-Anfrage",
    title: "Partner-Anfrage",
    tagline: "Server, Creator oder Marke? Schlag uns eine Zusammenarbeit vor.",
    description:
      "Du hast einen Discord-Server, einen Kanal oder eine Idee, die zu Jannik und dem Treffpunkt passt? Erzähl uns, wer ihr seid und was ihr vorhabt. Das Team schaut sich jede Anfrage an und meldet sich – ein Gespräch gibt es nur, wenn es passt.",
  },
};

/** Treffpunkt-Partner: Discord-Server, Creator oder Marken schlagen eine Partnerschaft vor. Startet geschlossen. */
export const PARTNER_SEED: KindSeed = {
  type: { key: "partner", name: PARTNER_TEXT.typeName, description: "Partnerschaften mit dem Discord-Server Jannikjbi's Treffpunkt" },
  position: {
    slug: "partner-anfrage",
    title: PARTNER_TEXT.title,
    tagline: PARTNER_TEXT.tagline,
    description: PARTNER_TEXT.description,
    icon: "handshake",
    status: "CLOSED",
    cooldownDays: 30,
    tasks: [
      "Formular ausfüllen: wer ihr seid und was ihr vorschlagt",
      "Das Team prüft, ob es zum Treffpunkt passt",
      "Antwort per DM und im Portal – bei Fragen schreiben wir dir",
    ],
    requirements: [
      "Ihr passt zu Jannik und der Community (kein NSFW, kein Hate, keine Glücksspiel-Werbung)",
      "Ehrliche Angaben zu Größe und Zielgruppe",
      "Du bist auf dem Treffpunkt-Discord, damit wir dich erreichen",
    ],
    sections: [
      {
        key: "partner.about",
        title: "Über euch",
        description: "Ein paar Basics, damit wir wissen, mit wem wir es zu tun haben.",
        questions: [
          { key: "partner.type", label: "Was seid ihr?", type: "SELECT", options: ["Discord-Server", "Streamer / Content Creator", "Marke / Unternehmen", "Sonstiges"] },
          { key: "partner.name", label: "Name des Servers, Kanals oder der Marke", type: "SHORT_TEXT", maxLength: 100 },
          { key: "partner.link", label: "Link (Einladung, Kanal oder Website)", type: "URL", placeholder: "https://…" },
          PARTNER_INVITE_QUESTION,
          {
            key: "partner.size",
            label: "Wie groß seid ihr ungefähr? (Mitglieder bzw. Follower)",
            type: "SELECT",
            options: ["unter 100", "100–500", "500–2.000", "über 2.000"],
          },
          { key: "partner.topic", label: "Worum geht es bei euch – und wer ist eure Zielgruppe?", type: "LONG_TEXT", minLength: 60, maxLength: 1500 },
        ],
      },
      {
        key: "partner.idea",
        title: "Eure Idee",
        description: "Je konkreter, desto schneller können wir antworten.",
        questions: [
          {
            key: "partner.proposal",
            label: "Was schlagt ihr vor?",
            type: "LONG_TEXT",
            minLength: 80,
            maxLength: 2000,
            placeholder: "z. B. Partner-Posts tauschen, gemeinsames Event, Gast im Stream …",
          },
          { key: "partner.benefit", label: "Was haben beide Seiten davon?", type: "LONG_TEXT", minLength: 60, maxLength: 1500 },
          { key: "partner.timing", label: "Gibt es einen Zeitraum oder eine Frist?", type: "SHORT_TEXT", required: false, maxLength: 200, placeholder: "Optional" },
        ],
      },
    ],
  },
  templates: [
    {
      category: "EINGANG",
      title: "Partner – Anfrage angekommen",
      body: "Moin {name},\n\ndanke für deine Partner-Anfrage ({bewerbungs_id})! Wir schauen sie uns in Ruhe an und melden uns – {bearbeitungszeit}.",
    },
    {
      category: "RUECKFRAGE",
      title: "Partner – Rückfrage",
      body: "Moin {name},\n\nzu deiner Partner-Anfrage haben wir noch eine Frage:\n\n{grund}\n\nAntworte einfach direkt hier im Portal.",
    },
    {
      category: "EINLADUNG",
      title: "Partner – kurzer Austausch",
      body: "Moin {name},\n\neure Idee klingt spannend! Lass uns kurz auf Discord sprechen – schreib uns im Portal zwei, drei Zeiten, an denen du kannst.",
    },
    {
      category: "ERINNERUNG",
      title: "Partner – Wir warten auf deine Antwort",
      body: "Moin {name},\n\nwir hatten dir zu deiner Partner-Anfrage {bewerbungs_id} eine Frage gestellt und noch nichts gehört. Melde dich gern in den nächsten Tagen – sonst schließen wir die Anfrage.",
    },
    {
      category: "ANNAHME",
      title: "Partner – Zusage",
      body: "Moin {name},\n\nwir sind dabei! 🤝 Danke für eure Anfrage – wir freuen uns auf die Zusammenarbeit.\n\n**So geht's weiter:**\n{grund}\n\nBei Fragen schreib uns einfach hier im Portal.",
    },
    {
      category: "ABLEHNUNG",
      title: "Partner – Absage",
      body: "Moin {name},\n\ndanke für eure Partner-Anfrage! Diesmal passt es leider nicht:\n\n{grund}\n\nIhr könnt ab dem **{sperrfrist}** gern eine neue Anfrage stellen.",
    },
    {
      category: "SONSTIGES",
      title: "Partner – Infos für Partner",
      body: "**Für Partner:**\n- Werbung und Partner-Posts laufen nur nach Absprache mit dem Team.\n- Affiliate-Links und Werbung kennzeichnen wir immer.\n- Ansprechpartner ist der Partner-Manager bzw. die Leitung im Ticket.",
    },
  ],
};

/**
 * Stream-Partner (Twitch, /antraege/stream-partner): Streamer und Creator wollen mit Jannik auf Twitch zusammenarbeiten –
 * gemeinsame Streams, Raids, Shoutouts oder eine eigene Idee. Eigenständig neben dem Treffpunkt: kein Eintrag
 * in die Partnerliste des Bots. Startet offen (jannikjbi.de/partner-werden, !partner und das Twitch-Panel zeigen hierher).
 */
/** Auswahl „Welche Zusammenarbeit stellst du dir vor?“ der Stream-Partner-Anfrage. */
export const STREAM_COLLAB_OPTIONS = ["Gemeinsamer Stream", "Gegenseitige Raids", "Shoutouts", "Gemeinsames Event oder Turnier", "Andere Idee"] as const;

/** Bausteine der Stream-Partner-Anfrage, deren erste Fassung live schon angelegt war (Titel → alter Text) – nur unveränderte werden ersetzt. */
export const STREAM_TEMPLATE_LEGACY: Record<string, string> = {
  "Stream-Partner – Kurz absprechen":
    "Moin {name},\n\ndeine Idee gefällt Jannik! Lass uns kurz auf Discord sprechen, wie ihr das umsetzt. Schreib hier zwei, drei Zeiten, die dir passen.\n\n{teammitglied}",
  "Stream-Partner – Twitch ist nicht der Treffpunkt":
    "Moin {name},\n\nkurz zur Einordnung: Eine Stream-Partnerschaft ist eine Zusammenarbeit auf Twitch (gemeinsame Streams, Raids, Shoutouts) – das ist etwas anderes als die Partnerliste vom Treffpunkt auf Discord. Hast du auch einen Discord-Server, den du als Partner eintragen lassen willst? Dafür gibt es im Portal die Anfrage „Treffpunkt-Partner“ unter /partner.\n\n{teammitglied}",
};

export const STREAM_SEED: KindSeed = {
  type: { key: "stream", name: "Stream-Partner (Twitch)", description: "Zusammenarbeit mit Jannik auf Twitch" },
  position: {
    slug: "stream-partner",
    title: "Stream-Partner",
    tagline: "Du streamst? Lass uns auf Twitch zusammenarbeiten.",
    description:
      "Du streamst auf Twitch und kannst dir eine Zusammenarbeit mit Jannik vorstellen – gemeinsame Streams, Raids, Shoutouts oder eine ganz eigene Idee? Erzähl uns, wer du bist, was du streamst und was dir vorschwebt. Jannik schaut sich jede Anfrage selbst an. Versprechen gibt es vorher keine: Du schlägst vor, wir melden uns. Das ist unabhängig vom Treffpunkt-Discord – für Partnerschaften mit Discord-Servern gibt es die Treffpunkt-Partner-Anfrage.",
    icon: "twitch",
    status: "OPEN",
    cooldownDays: 30,
    tasks: [
      "Kurzes Formular: dein Kanal, was du streamst und was du dir vorstellst",
      "Jannik schaut sich deinen Kanal und deine Idee an",
      "Antwort per DM und im Portal – bei Fragen melden wir uns",
    ],
    requirements: [
      "Du streamst selbst (Twitch, gern auch weitere Plattformen)",
      "Ehrliche Angaben zu Zuschauern und Streamzeiten – Größe ist kein Ausschlusskriterium",
      "Passt zu Jannik und der Community: kein NSFW, kein Hate, keine Glücksspiel-Streams",
      "Du bist auf dem Treffpunkt-Discord, damit wir dich erreichen",
    ],
    sections: [
      {
        key: "stream.channel",
        title: "Dein Kanal",
        description: "Damit wir uns ein Bild machen können.",
        questions: [
          { key: "stream.twitch", label: "Dein Twitch-Kanal", type: "URL", placeholder: "https://twitch.tv/…" },
          {
            key: "stream.links",
            label: "Weitere Kanäle (YouTube, TikTok, Kick …)",
            type: "LONG_TEXT",
            required: false,
            maxLength: 500,
            placeholder: "Optional – ein Link pro Zeile",
          },
          { key: "stream.content", label: "Was streamst du?", type: "LONG_TEXT", minLength: 15, maxLength: 600, placeholder: "z. B. GTA RP auf NRW Roleplay, Just Chatting, Minecraft …" },
          { key: "stream.schedule", label: "Wann und wie oft streamst du?", type: "SHORT_TEXT", maxLength: 200, placeholder: "z. B. 3× pro Woche abends ab 19 Uhr" },
          {
            key: "stream.viewers",
            label: "Wie viele Zuschauer hast du im Schnitt? (ehrlich – das ist kein Ausschlusskriterium)",
            type: "SELECT",
            options: ["unter 10", "10–30", "30–100", "100–500", "über 500"],
          },
        ],
      },
      {
        key: "stream.idea",
        title: "Eure Zusammenarbeit",
        description: "Du schlägst vor – je konkreter, desto schneller können wir antworten.",
        questions: [
          {
            key: "stream.collab_type",
            label: "Welche Zusammenarbeit stellst du dir vor?",
            helpText: "Mehrere möglich.",
            type: "MULTI_SELECT",
            options: [...STREAM_COLLAB_OPTIONS],
          },
          {
            key: "stream.collab_idea",
            label: "Erzähl kurz von deiner Idee",
            type: "LONG_TEXT",
            minLength: 30,
            maxLength: 1500,
            placeholder: "z. B. ein gemeinsamer GTA-RP-Abend, gegenseitige Raids nach dem Stream oder ein kleines Turnier – was, wann, wie oft?",
          },
          {
            key: "stream.fit",
            label: "Warum passt ihr zusammen?",
            type: "LONG_TEXT",
            minLength: 20,
            maxLength: 800,
            placeholder: "z. B. gleiches Spiel, ähnliche Community, gleiche Streamzeiten …",
          },
        ],
      },
    ],
  },
  templates: [
    {
      category: "EINGANG",
      title: "Stream-Partner – Anfrage angekommen",
      body: "Moin {name}! 👋\n\ndanke für deine Stream-Partner-Anfrage ({bewerbungs_id}). Jannik schaut sich deinen Kanal und deine Idee in Ruhe an und meldet sich – {bearbeitungszeit}.\n\n{teammitglied}",
    },
    {
      category: "RUECKFRAGE",
      title: "Stream-Partner – Rückfrage",
      body: "Moin {name},\n\nzu deiner Stream-Partner-Anfrage haben wir noch eine Frage:\n\n{grund}\n\nAntworte einfach direkt hier im Portal.\n\n{teammitglied}",
    },
    {
      category: "EINLADUNG",
      title: "Stream-Partner – Kurz absprechen",
      body: "Moin {name},\n\ndeine Idee gefällt Jannik! Lass uns kurz auf Discord absprechen, wie ihr das umsetzt – wann, welches Spiel, wer raidet wen. Schreib hier zwei, drei Zeiten, die dir passen.\n\n{teammitglied}",
    },
    {
      category: "ERINNERUNG",
      title: "Stream-Partner – Noch aktuell?",
      body: "Moin {name},\n\nwir hatten dir zu {bewerbungs_id} geschrieben und noch nichts gehört. Ist die Zusammenarbeit für dich noch aktuell? Sonst schließen wir die Anfrage in ein paar Tagen.\n\n{teammitglied}",
    },
    {
      category: "ANNAHME",
      title: "Stream-Partner – Zusage",
      body: "Moin {name}! 🎉\n\nJannik ist dabei – lass uns zusammen auf Twitch loslegen.\n\n**So machen wir's:**\n{grund}\n\nAlles Weitere (Termine, Absprachen) läuft hier im Portal oder per DM.\n\n{teammitglied}",
    },
    {
      category: "ABLEHNUNG",
      title: "Stream-Partner – Passt gerade nicht",
      body: "Moin {name},\n\ndanke für deine Anfrage! Gerade passt eine Zusammenarbeit leider nicht:\n\n{grund}\n\nDas sagt nichts über deinen Kanal – ab dem **{sperrfrist}** kannst du gern wieder anfragen. Viel Erfolg beim Streamen! 💜\n\n{teammitglied}",
    },
    {
      category: "SONSTIGES",
      title: "Stream-Partner – Twitch ist nicht der Treffpunkt",
      body: "Moin {name},\n\nkurz zur Einordnung: Eine Stream-Partnerschaft ist eine Zusammenarbeit auf Twitch (gemeinsame Streams, Raids, Shoutouts) – das ist etwas anderes als die Partnerliste vom Treffpunkt auf Discord. Hast du auch einen Discord-Server, den du als Partner eintragen lassen willst? Dafür gibt es im Portal unter Anträge die Anfrage „Treffpunkt-Partner“ (/antraege/partner).\n\n{teammitglied}",
    },
    {
      category: "SONSTIGES",
      title: "Stream-Partner – Das ist abgemacht",
      body: "Moin {name},\n\nschön, dass es klappt! Damit nichts verloren geht, hier nochmal kurz, was wir abgemacht haben:\n\n{grund}\n\nWenn sich bei dir etwas ändert (Termin, Spiel, Streamzeit), schreib einfach hier. Wir freuen uns drauf! 💜\n\n{teammitglied}",
    },
  ],
};

/** ⚜️ Owner und Co-Owner – Werbe-Anträge sehen nur sie und die Admins. */
const LEAD_ROLE_IDS = ["1573541450833199276", "1573541451806285917"];

/**
 * Sponsoring-Anfrage (/antraege/sponsoring): Jannik soll ein Spiel, eine App oder ein Produkt vorstellen
 * (Discord-Server → Partner-Anfrage). Startet offen, nur für die Leitung sichtbar. Weitere Anträge
 * legen Admins im Team-Bereich an (Positionen & Fragen → Neuer Antrag).
 */
export const PROMO_SEED: KindSeed = {
  type: { key: "promo", name: "Anträge", description: "Anträge an Jannik, z. B. Sponsoring-Anfragen" },
  position: {
    slug: "sponsoring",
    title: "Sponsoring-Anfrage",
    tagline: "Spiel, App oder Produkt? Frag an, ob Jannik es vorstellt.",
    description:
      "Du entwickelst ein Spiel, hast eine App oder ein Produkt und möchtest, dass Jannik es im Stream, in einem Short oder auf Social Media vorstellt? Erzähl kurz, worum es geht und was du dir vorstellst. Jannik schaut sich jede Anfrage selbst an und sagt nur zu, wenn es zu ihm und der Community passt – egal ob bezahlt oder nicht. Für Discord-Server und Partnerschaften gibt es die Partner-Anfrage.",
    icon: "megaphone",
    status: "OPEN",
    cooldownDays: 14,
    teamRoleIds: LEAD_ROLE_IDS,
    tasks: [
      "Kurzes Formular: was vorgestellt werden soll und was du dir vorstellst",
      "Jannik prüft, ob es zu ihm und der Community passt",
      "Antwort per DM und im Portal – bei Fragen melden wir uns",
    ],
    requirements: [
      "Passt zu Jannik und der Community – kein NSFW, kein Hate, kein Glücksspiel, keine Wetten oder Krypto",
      "Ehrliche Angaben – bezahlte oder gesponserte Inhalte werden immer als Werbung gekennzeichnet",
      "Du bist auf dem Treffpunkt-Discord, damit wir dich erreichen",
    ],
    sections: [
      {
        key: "promo.offer",
        title: "Deine Anfrage",
        description: "Nur das Wichtigste – Details klären wir per Nachricht.",
        questions: [
          { key: "promo.name", label: "Wer steckt dahinter? (Name, Studio oder Firma)", type: "SHORT_TEXT", maxLength: 100 },
          { key: "promo.category", label: "Was soll vorgestellt werden?", type: "SELECT", options: ["Spiel", "App / Software", "Produkt", "Sonstiges"] },
          { key: "promo.link", label: "Link (Store-Seite oder Website)", type: "URL", placeholder: "https://…" },
          {
            key: "promo.pitch",
            label: "Worum geht es – und was stellst du dir vor?",
            type: "LONG_TEXT",
            minLength: 50,
            maxLength: 1500,
            placeholder: "z. B. Spiel im Stream anspielen, ein Short dazu, Keys verlosen – und wann (Release)?",
          },
          {
            key: "promo.compensation",
            label: "Was bietest du an?",
            type: "SELECT",
            options: ["Bezahlte Kooperation", "Kostenloser Key oder kostenloses Produkt", "Keys oder Preise für ein Giveaway", "Nichts – einfach eine Anfrage"],
          },
        ],
      },
    ],
  },
  templates: [
    {
      category: "EINGANG",
      title: "Antrag – Danke, ist angekommen",
      body: "Moin {name}! 👋\n\ndeine Anfrage ist angekommen – danke, dass du an Jannik gedacht hast.\n\nJannik schaut sich jede Anfrage persönlich an, {bearbeitungszeit}. Den Stand siehst du jederzeit hier: {dashboard_link}\n\nÄndert sich bei dir etwas (Termin, Link, Konditionen)? Schreib es einfach direkt hier dazu.\n\n{teammitglied}",
    },
    {
      category: "EINGANG",
      title: "Antrag – Kurzer Zwischenstand",
      body: "Moin {name},\n\nkurzes Update zu {bewerbungs_id}: Deine Anfrage liegt bei Jannik, er hat sie auf dem Schirm. Sobald es eine Entscheidung gibt, melden wir uns – du musst nichts weiter tun.\n\n{teammitglied}",
    },
    {
      category: "RUECKFRAGE",
      title: "Antrag – Eine Info fehlt noch",
      body: "Moin {name},\n\ndamit Jannik entscheiden kann, fehlt uns noch eine Sache:\n\n{grund}\n\nAntworte einfach direkt hier im Portal – dann geht's weiter.\n\n{teammitglied}",
    },
    {
      category: "RUECKFRAGE",
      title: "Antrag – Key zum Anschauen",
      body: "Moin {name},\n\nJannik würde sich dein Projekt gern selbst anschauen, bevor er zusagt. Kannst du uns einen Key oder Testzugang schicken?\n\nBitte nur hier im Portal, nicht öffentlich im Discord – so landet er sicher bei Jannik.\n\n{teammitglied}",
    },
    {
      category: "RUECKFRAGE",
      title: "Antrag – Termin und Rahmen klären",
      body: "Moin {name},\n\nklingt spannend! Damit wir planen können, noch drei kurze Fragen:\n- Gibt es einen festen Termin (z. B. Release oder Event)?\n- Wie stellst du dir das konkret vor – Stream, Short oder Post?\n- Gibt es Vorgaben, die wir kennen sollten?\n\n{teammitglied}",
    },
    {
      category: "EINLADUNG",
      title: "Antrag – Lass uns kurz sprechen",
      body: "Moin {name},\n\ndas könnte gut passen – lass uns kurz auf Discord sprechen, ca. 15 Minuten. Schreib hier zwei, drei Zeiten, die dir passen, dann meldet sich Jannik oder jemand aus dem Team.\n\n{teammitglied}",
    },
    {
      category: "ERINNERUNG",
      title: "Antrag – Noch aktuell?",
      body: "Moin {name},\n\nwir hatten dir zu {bewerbungs_id} geschrieben und noch nichts gehört. Ist das Thema bei dir noch aktuell?\n\nWenn wir in den nächsten Tagen nichts hören, schließen wir die Anfrage – du kannst aber jederzeit eine neue stellen.\n\n{teammitglied}",
    },
    {
      category: "ANNAHME",
      title: "Antrag – Jannik ist dabei",
      body: "Moin {name}! 🎉\n\ngute Nachrichten: Jannik ist dabei.\n\n**So machen wir's:**\n{grund}\n\nWichtig: Was bezahlt oder gesponsert ist, kennzeichnet Jannik im Stream und in Posts als Werbung – das ist Pflicht und fair für alle. Und Jannik sagt immer ehrlich, was er denkt; vorgeschriebene Texte liest er nicht vor.\n\nFragen? Schreib einfach hier im Portal.\n\n{teammitglied}",
    },
    {
      category: "ANNAHME",
      title: "Antrag – Zusage mit Giveaway",
      body: "Moin {name}! 🎁\n\nJannik ist dabei – und die Community freut sich aufs Giveaway.\n\n**Was wir dafür brauchen:**\n- Anzahl und Art der Preise (z. B. 5× Steam-Key)\n- Bis wann die Keys eingelöst werden müssen\n- Die Keys selbst – bitte nur hier im Portal, nie öffentlich\n\n**Ablauf:** {grund}\n\nDie Gewinner zieht Jannik live, die Keys verschicken wir per DM.\n\n{teammitglied}",
    },
    {
      category: "ABLEHNUNG",
      title: "Antrag – Passt gerade nicht",
      body: "Moin {name},\n\ndanke, dass du an Jannik gedacht hast! Diesmal passt es leider nicht:\n\n{grund}\n\nDas sagt nichts über die Qualität deines Projekts – Jannik stellt nur vor, was wirklich zu seinen Streams und seiner Community passt. Ab dem **{sperrfrist}** kannst du gern wieder anfragen.\n\n{teammitglied}",
    },
    {
      category: "ABLEHNUNG",
      title: "Antrag – Grundsätzlich ausgeschlossen",
      body: "Moin {name},\n\ndanke für deine Anfrage. Werbung für Glücksspiel, Wetten, Krypto, Trading oder NSFW macht Jannik grundsätzlich nicht – auch nicht gegen Bezahlung. Deshalb kommen wir hier leider nicht zusammen.\n\nAlles Gute für dein Projekt!\n\n{teammitglied}",
    },
    {
      category: "ABLEHNUNG",
      title: "Antrag – Zeitlich nicht machbar",
      body: "Moin {name},\n\nan sich gefällt Jannik die Idee – zeitlich klappt es aber gerade nicht:\n\n{grund}\n\nWenn sich bei dir etwas verschiebt, stell gern ab dem **{sperrfrist}** eine neue Anfrage.\n\n{teammitglied}",
    },
    {
      category: "SONSTIGES",
      title: "Antrag – So läuft Werbung bei Jannik",
      body: "**So läuft Werbung bei Jannik:**\n- Jannik stellt nur vor, was er selbst gut findet und was zur Community passt.\n- Bezahlte oder gesponserte Inhalte werden immer als Werbung gekennzeichnet.\n- Jannik spielt und redet ehrlich – keine vorgeschriebenen Texte, keine garantierten Zuschauerzahlen.\n- Kein Glücksspiel, keine Wetten, kein Krypto, kein NSFW.\n- Absprachen, Termine und Keys laufen hier im Portal.",
    },
    {
      category: "SONSTIGES",
      title: "Antrag – Danke nach der Aktion",
      body: "Moin {name},\n\ndanke für die Zusammenarbeit! 🙌 Die Aktion ist durch – wir hoffen, sie hat sich für dich gelohnt.\n\nWenn du später wieder etwas hast, das zu Jannik passt: Stell einfach eine neue Sponsoring-Anfrage im Portal.\n\n{teammitglied}",
    },
  ],
};

/** Support-Ticket: Frage, Problem oder Meldung – im Portal oder direkt aus Discord. Startet offen. */
export const SUPPORT_SEED: KindSeed = {
  type: { key: "support", name: "Support-Tickets", description: "Fragen, Probleme und Meldungen an das Team" },
  position: {
    slug: "ticket",
    title: "Support-Ticket",
    tagline: "Frage, Problem oder etwas zu melden? Das Team hilft dir.",
    description:
      "Du hast eine Frage, ein Problem auf dem Discord oder willst etwas melden? Beschreib kurz, worum es geht – das Team meldet sich per DM. Antworten kannst du direkt in Discord oder hier im Portal. Schneller geht es aus Discord heraus: #ticket-erstellen → „Ticket erstellen“.",
    icon: "headset",
    status: "OPEN",
    cooldownDays: 0,
    tasks: ["Kurz beschreiben, worum es geht", "Das Team meldet sich per DM", "Antworten per Discord oder im Portal"],
    requirements: ["Du bist auf dem Treffpunkt-Discord, damit wir dich erreichen", "Bei Meldungen: bitte mit Name und Beweis (Screenshot, Link)"],
    sections: [
      {
        key: "support.ticket",
        title: "Dein Anliegen",
        description: "Je genauer, desto schneller können wir helfen.",
        questions: [
          { key: "support.category", label: "Worum geht es?", type: "SELECT", options: ["❓ Frage", "🛠️ Problem auf dem Discord", "🚨 Person oder Nachricht melden", "🤝 Partnerschaft & Werbung", "💬 Sonstiges"] },
          { key: "support.subject", label: "Betreff", type: "SHORT_TEXT", maxLength: 100, placeholder: "z. B. Meine Rolle fehlt" },
          { key: "support.details", label: "Beschreibung", type: "LONG_TEXT", minLength: 10, maxLength: 2000, placeholder: "Was ist passiert? Wer ist beteiligt? Links oder Screenshots helfen." },
        ],
      },
    ],
  },
  templates: [
    { category: "EINGANG", title: "Ticket – Schauen wir uns an", body: "Moin {name}! 👋\n\ndanke für dein Ticket {bewerbungs_id}. Wir schauen es uns an und melden uns gleich.\n\n{teammitglied}" },
    { category: "RUECKFRAGE", title: "Ticket – Kurze Rückfrage", body: "Moin {name},\n\ndamit wir dir helfen können, brauchen wir noch eine Info:\n\n{grund}\n\nAntworte einfach mit „Zurückschreiben“ unter dieser Nachricht.\n\n{teammitglied}" },
    { category: "ANNAHME", title: "Ticket – Erledigt", body: "Moin {name},\n\ndein Ticket {bewerbungs_id} ist erledigt:\n\n{grund}\n\nWenn noch etwas ist, mach einfach ein neues Ticket auf. Schönen Tag noch! 💜\n\n{teammitglied}" },
    { category: "ABLEHNUNG", title: "Ticket – Können wir nicht helfen", body: "Moin {name},\n\nzu deinem Ticket {bewerbungs_id}: Hier können wir leider nicht weiterhelfen.\n\n{grund}\n\n{teammitglied}" },
    { category: "EINLADUNG", title: "Ticket – Kurz im Voice klären", body: "Moin {name},\n\nzu deinem Ticket {bewerbungs_id}: Das klären wir am besten kurz im Voice. Schreib einfach, wann du Zeit hast – dann holt dich jemand aus dem Team in den Support-Raum.\n\n{teammitglied}" },
    { category: "SONSTIGES", title: "Ticket – Weitergeleitet", body: "Moin {name},\n\ndein Ticket {bewerbungs_id} haben wir an die Leitung weitergegeben – die meldet sich bei dir. Du musst nichts weiter tun.\n\n{teammitglied}" },
    { category: "ERINNERUNG", title: "Ticket – Noch aktuell?", body: "Moin {name},\n\nwir hatten dir zu {bewerbungs_id} geschrieben und noch nichts gehört. Ist das Thema noch aktuell? Sonst schließen wir das Ticket in ein paar Tagen.\n\n{teammitglied}" },
  ],
};

/** Weitere Bewerbungsarten neben „Team“: Treffpunkt-Partner, Stream-Partner (Twitch), Anträge (Sponsoring-Anfrage) und Support-Tickets. */
export const KIND_SEEDS: KindSeed[] = [PARTNER_SEED, STREAM_SEED, PROMO_SEED, SUPPORT_SEED];
