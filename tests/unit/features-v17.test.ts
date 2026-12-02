import { describe, expect, it } from "vitest";
import { creatorLinks, inviteCode, isPartnerTier, partnerAnswers, partnerInvite, suggestedTier } from "@/lib/partner/invite";
import { partnerPlan, retryDelayMs } from "@/lib/partner/sync";
import { validateSection, type FormQuestion, type FormSectionDef } from "@/lib/applications/form";
import { faqId, faqListSchema, matchFaq, parseFaq, scoreFaq, words, type FaqEntry } from "@/lib/support/faq";
import { groupIdeas } from "@/lib/stream-ideas";
import { kindRows, workRows, type StatApp } from "@/lib/team/kind-stats";
import { PARTNER_SEED } from "@/lib/setup/kinds-seed";

describe("Partner-Anfrage → Partnerliste beim Bot", () => {
  it("erkennt Einladungslinks wie der Bot", () => {
    expect(inviteCode("https://discord.gg/pssUMR83E3")).toBe("pssUMR83E3");
    expect(inviteCode("discord.gg/abc-12")).toBe("abc-12");
    expect(inviteCode("https://discord.com/invite/Treff123")).toBe("Treff123");
    expect(inviteCode("https://discordapp.com/invite/xyz99/")).toBe("xyz99");
    expect(inviteCode("https://twitch.tv/jannikjbi")).toBeNull();
    expect(inviteCode("https://discord.gg/")).toBeNull();
    expect(inviteCode(undefined)).toBeNull();
  });

  it("Einladung aus eigenem Feld, sonst aus dem allgemeinen Link", () => {
    const a = partnerAnswers([
      { key: "partner.type", value: "Discord-Server" },
      { key: "partner.link", value: "https://discord.gg/alt123" },
      { key: "partner.invite", value: " https://discord.gg/neu456 " },
    ]);
    expect(partnerInvite(a)).toBe("https://discord.gg/neu456");
    expect(partnerInvite({ ...a, invite: null })).toBe("https://discord.gg/alt123");
    expect(partnerInvite({ ...a, invite: null, link: "https://example.com" })).toBeNull();
  });

  it("schlägt die Stufe vor: Creator, Nachbar für kleine Server, sonst Stammgast", () => {
    const base = { type: "Discord-Server", name: "X", link: null, invite: "https://discord.gg/a1", size: "100–500" };
    expect(suggestedTier(base)).toBe("partner");
    expect(suggestedTier({ ...base, size: "unter 100" })).toBe("klein");
    expect(suggestedTier({ ...base, type: "Streamer / Content Creator", invite: null, link: "https://twitch.tv/x" })).toBe("creator");
    // Creator mit eigenem Server → als Server eintragen
    expect(suggestedTier({ ...base, type: "Streamer / Content Creator" })).toBe("partner");
    expect(isPartnerTier("premium")).toBe(true);
    expect(isPartnerTier("gold")).toBe(false);
  });

  it("plant den Eintrag – ohne Einladung bzw. Link wird nichts erfunden", () => {
    const a = { type: "Discord-Server", name: "X", link: null, invite: "https://discord.gg/a1", size: null };
    expect(partnerPlan(a, "partner")).toEqual({ kind: "server", invite: "https://discord.gg/a1" });
    expect(partnerPlan({ ...a, invite: null }, "premium").kind).toBe("none");
    const c = { ...a, type: "Streamer / Content Creator", invite: null, link: "https://twitch.tv/x, https://youtube.com/@x" };
    expect(partnerPlan(c, "creator")).toEqual({ kind: "creator", links: ["https://twitch.tv/x", "https://youtube.com/@x"] });
    expect(creatorLinks({ ...c, link: "https://discord.gg/abc12" })).toEqual([]);
  });

  it("wartet zwischen Versuchen immer länger", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBeGreaterThan(retryDelayMs(1));
    expect(retryDelayMs(99)).toBe(retryDelayMs(5));
  });

  it("die Frage nach dem Einladungslink steht direkt hinter dem allgemeinen Link", () => {
    const keys = PARTNER_SEED.position.sections[0].questions.map((q) => q.key);
    expect(keys.indexOf("partner.invite")).toBe(keys.indexOf("partner.link") + 1);
  });
});

describe("Formular: Einladungslink bei Discord-Servern", () => {
  const q = (id: string, key: string, type: FormQuestion["type"], extra: Partial<FormQuestion> = {}): FormQuestion => ({
    id,
    key,
    label: key,
    helpText: null,
    placeholder: null,
    type,
    required: true,
    minLength: null,
    maxLength: null,
    minValue: null,
    maxValue: null,
    options: [],
    ...extra,
  });
  const section: FormSectionDef = {
    id: "s1",
    key: "partner.about",
    general: false,
    title: "Über euch",
    description: null,
    questions: [
      q("t", "partner.type", "SELECT", { options: ["Discord-Server", "Streamer / Content Creator"] }),
      q("l", "partner.link", "URL"),
      q("i", "partner.invite", "URL", { required: false }),
    ],
  };

  it("Pflicht bei Discord-Server, außer der allgemeine Link ist schon eine Einladung", () => {
    expect(validateSection(section, { t: "Discord-Server", l: "https://example.com" }).i).toMatch(/Einladungslink/);
    expect(validateSection(section, { t: "Discord-Server", l: "https://discord.gg/abc12" }).i).toBeUndefined();
    expect(validateSection(section, { t: "Discord-Server", l: "https://example.com", i: "https://discord.gg/abc12" }).i).toBeUndefined();
  });

  it("kein Pflichtfeld für Creator, aber wenn ausgefüllt, muss es eine Einladung sein", () => {
    expect(validateSection(section, { t: "Streamer / Content Creator", l: "https://twitch.tv/x" }).i).toBeUndefined();
    expect(validateSection(section, { t: "Streamer / Content Creator", l: "https://twitch.tv/x", i: "https://twitch.tv/x" }).i).toMatch(/discord\.gg/);
  });
});

describe("Selbsthilfe vor dem Ticket (FAQ)", () => {
  const faq: FaqEntry[] = parseFaq([
    { id: "rolle", question: "Meine Rolle fehlt – was tun?", answer: "Verifiziere dich im Kanal #verifizieren, dann bekommst du 👤 User.", keywords: "rolle verifizieren user", link: null, linkLabel: null },
    { id: "bewerbung", question: "Warum kann ich meine Bewerbung nicht absenden?", answer: "Absenden geht nur mit 👤 User und nach der Mindestzeit.", keywords: "absenden abschicken", link: "/dashboard", linkLabel: "Dashboard" },
    { id: "partner", question: "Wie werden wir Partner?", answer: "Stell eine Partner-Anfrage.", keywords: "partnerschaft server", link: "/partner", linkLabel: null },
  ]);

  it("findet passende Einträge, auch bei Wortformen", () => {
    expect(matchFaq(faq, "Hallo, meine Rolle ist weg")[0]?.id).toBe("rolle");
    expect(matchFaq(faq, "Ich kann die Bewerbung nicht abschicken")[0]?.id).toBe("bewerbung");
    expect(matchFaq(faq, "Wir wollen eine Partnerschaft mit eurem Server")[0]?.id).toBe("partner");
  });

  it("schlägt ohne echten Treffer nichts vor (Füllwörter zählen nicht)", () => {
    expect(matchFaq(faq, "Hallo ich habe eine Frage")).toEqual([]);
    expect(matchFaq(faq, "")).toEqual([]);
    expect(words("Hallo, ich habe ein Problem mit dem Team")).toEqual([]);
    // nur ein Treffer in der Antwort reicht nicht
    expect(scoreFaq(faq[0], "Kanal")).toBe(1);
    expect(matchFaq(faq, "Kanal")).toEqual([]);
  });

  it("prüft gespeicherte Einträge: Links nur intern oder https, kaputte fallen weg", () => {
    expect(faqListSchema.safeParse([{ id: "a", question: "Frage eins?", answer: "Eine Antwort, lang genug.", link: "javascript:alert(1)" }]).success).toBe(false);
    expect(faqListSchema.safeParse([{ id: "a", question: "Frage eins?", answer: "Eine Antwort, lang genug.", link: "http://x.de" }]).success).toBe(false);
    expect(faqListSchema.parse([{ id: "a", question: "Frage eins?", answer: "Eine Antwort, lang genug.", link: "" }])[0].link).toBeNull();
    expect(parseFaq([{ id: "x" }, null, "kaputt"])).toEqual([]);
    expect(parseFaq("nicht-mal-ein-array")).toEqual([]);
  });

  it("baut eindeutige IDs", () => {
    expect(faqId("Wie werde ich Partner?", new Set())).toBe("wie-werde-ich-partner");
    expect(faqId("Größe?", new Set(["grosse"]))).toBe("grosse-2");
  });
});

describe("Stream-Ideen", () => {
  const idea = (id: string, status: string, daumen: number, erstellt: number, geaendert: number | null = null) => ({
    id,
    status,
    daumen,
    erstellt,
    geaendert,
    zu: ["umgesetzt", "abgelehnt", "doppelt"].includes(status),
  });

  it("ordnet wie die Top-Liste in Discord", () => {
    const g = groupIdeas([idea("a", "neu", 2, 3), idea("b", "geplant", 5, 2), idea("c", "neu", 2, 1), idea("d", "umgesetzt", 9, 1, 10), idea("e", "umgesetzt", 1, 1, 20), idea("f", "abgelehnt", 3, 1)]);
    expect(g.top.map((x) => x.id)).toEqual(["b", "c", "a"]);
    expect(g.soon.map((x) => x.id)).toEqual(["b"]);
    expect(g.done.map((x) => x.id)).toEqual(["e", "d"]);
    expect(g.closed.map((x) => x.id)).toEqual(["f"]);
  });
});

describe("Team-Statistik nach Art", () => {
  const h = (n: number) => new Date(Date.UTC(2026, 11, 1) + n * 3_600_000);
  const app = (kind: StatApp["kind"], status: StatApp["status"], sub: number, reply: number | null, dec: number | null): StatApp => ({
    kind,
    status,
    submittedAt: h(sub),
    firstReplyAt: reply === null ? null : h(reply),
    decidedAt: dec === null ? null : h(dec),
  });

  it("zählt offen/ohne Antwort und rechnet Mediane", () => {
    const open = [app("support", "SUBMITTED", 0, null, null), app("support", "IN_REVIEW", 5, 6, null), app("team", "SUBMITTED", 1, null, null)];
    const range = [...open, app("support", "ACCEPTED", 0, 2, 10), app("support", "REJECTED", 0, 4, 30)];
    const rows = kindRows(open, range, h(10));
    const support = rows.find((r) => r.kind === "support")!;
    expect(support.open).toBe(2);
    expect(support.openNoReply).toBe(1);
    expect(support.oldestOpenHours).toBe(10);
    expect(support.received).toBe(4);
    expect(support.closed).toBe(2);
    expect(support.firstReplyHours).toBe(2); // Median aus 1, 2, 4
    expect(support.closeHours).toBe(20); // Median aus 10, 30
    expect(rows.find((r) => r.kind === "partner")!.open).toBe(0);
  });

  it("wer bearbeitet was: nur Team, pro Art", () => {
    const names = new Map([["u1", "Anna"], ["u2", "Ben"]]);
    const rows = workRows(
      names,
      [{ userId: "u1", kind: "support" }, { userId: "u1", kind: "support" }, { userId: "u2", kind: "team" }, { userId: "fremd", kind: "team" }, { userId: null, kind: "team" }],
      [{ userId: "u2", kind: "partner" }],
    );
    expect(rows.map((r) => r.name)).toEqual(["Anna", "Ben"]);
    expect(rows[0].byKind.support).toEqual({ replies: 2, closed: 0 });
    expect(rows[1].byKind.partner.closed).toBe(1);
    expect(rows[1].replies + rows[1].closed).toBe(2);
  });
});
