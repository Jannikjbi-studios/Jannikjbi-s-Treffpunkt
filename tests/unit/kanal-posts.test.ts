import { describe, expect, it, vi } from "vitest";
import { clipNachricht, kanaele, meilensteinNachricht, meilensteinPost, naechstesZiel, neueEintraege, planWoche, runKanalPosts, streamplanNachricht, KANAL_STANDARD } from "@/lib/kanal/posts";

describe("Kanal-Posts: Meilensteine", () => {
  it("erster Lauf merkt sich nur den Stand", () => {
    expect(meilensteinPost(undefined, 130)).toEqual({ posten: null, merken: 100 });
    expect(meilensteinPost(undefined, 263)).toEqual({ posten: null, merken: 250 });
  });
  it("nur runde Zahlen werden angekündigt", () => {
    expect(meilensteinPost(100, 149)).toEqual({ posten: null, merken: 100 });
    expect(meilensteinPost(100, 150)).toEqual({ posten: 150, merken: 150 });
    expect(meilensteinPost(250, 299)).toEqual({ posten: null, merken: 250 });
    expect(meilensteinPost(250, 300)).toEqual({ posten: 300, merken: 300 });
    expect(meilensteinPost(1900, 2040)).toEqual({ posten: 2000, merken: 2000 });
    expect(meilensteinPost(2000, 2400)).toEqual({ posten: null, merken: 2000 });
    expect(meilensteinPost(2000, 2500)).toEqual({ posten: 2500, merken: 2500 });
  });
  it("bei einem Sprung nur die höchste, bei Rückgang nichts", () => {
    expect(meilensteinPost(100, 215)).toEqual({ posten: 200, merken: 200 });
    expect(meilensteinPost(150, 140)).toEqual({ posten: null, merken: 150 });
  });
  it("feste Schrittweite aus der Umgebung geht weiter", () => {
    expect(meilensteinPost(120, 150, 30)).toEqual({ posten: 150, merken: 150 });
  });
  it("nächstes Ziel ist die nächste runde Zahl", () => {
    expect(naechstesZiel(150)).toBe(200);
    expect(naechstesZiel(450)).toBe(500);
    expect(naechstesZiel(500)).toBe(600);
    expect(naechstesZiel(1900)).toBe(2000);
  });
  it("Ankündigung ist ein Embed ohne Erwähnungen", () => {
    const m = meilensteinNachricht("youtube", 150, undefined, new Date("2026-12-07T12:00:00Z"));
    expect(m.content).toBeUndefined();
    expect(m.embeds?.[0]).toMatchObject({ title: "🎉 150 Abos auf YouTube!", url: "https://www.youtube.com/@jannikjbi" });
    expect(m.embeds?.[0].description).toContain("**200 Abos**");
    expect(m.allowed_mentions).toEqual({ parse: [] });
  });
});

describe("Kanal-Posts: Clips/Shorts", () => {
  const i = (id: string, datum: string) => ({ id, url: `https://x.test/${id}`, titel: id, datum });
  it("nur Unbekanntes, älteste zuerst, höchstens 5", () => {
    const items = [i("c", "2026-12-03"), i("a", "2026-12-01"), i("b", "2026-12-02")];
    expect(neueEintraege(items, new Set(["b"])).map((x) => x.id)).toEqual(["a", "c"]);
    const viele = Array.from({ length: 8 }, (_, n) => i(`n${n}`, `2026-12-0${n + 1}`));
    expect(neueEintraege(viele, new Set()).map((x) => x.id)).toEqual(["n3", "n4", "n5", "n6", "n7"]);
  });
  it("keine Markdown-Tricks und keine Pings im Titel", () => {
    const m = clipNachricht("clip", { id: "1", url: "https://clips.twitch.tv/x", titel: "**@everyone**", datum: "", von: "a_b" });
    expect(m.content).not.toContain("**@everyone**");
    expect(m.allowed_mentions).toEqual({ parse: [] });
  });
});

describe("Kanal-Posts: Streamplan", () => {
  it("Sonntag ab 18 Uhr ist schon die nächste Woche dran", () => {
    expect(planWoche(new Date("2026-12-06T16:59:00Z"))).toBe("2026-11-30"); // So 17:59 Berlin
    expect(planWoche(new Date("2026-12-06T17:00:00Z"))).toBe("2026-12-07"); // So 18:00 Berlin
    expect(planWoche(new Date("2026-12-09T10:00:00Z"))).toBe("2026-12-07"); // Mittwoch
  });
  it("Nachricht mit allen Tagen", () => {
    const m = streamplanNachricht("2026-12-07", [
      { datum: "2026-12-07", frei: false, start: "17:30", ende: "22:30", titel: "Erster Tag Justiz ⚖️" },
      { datum: "2026-12-08", frei: true, start: null, ende: null, titel: null },
    ]);
    expect(m.content).toContain("Streamplan 07.12. – 13.12.");
    expect(m.content).toContain("**Mo 07.12.** · 17:30–22:30 · Erster Tag Justiz ⚖️");
    expect(m.content).toContain("**Di 08.12.** · frei");
  });
  it("Kanäle mit Standardwerten", () => {
    expect(kanaele({})).toEqual({ meilensteine: KANAL_STANDARD.meilensteine, clips: KANAL_STANDARD.clips, streamplan: KANAL_STANDARD.streamplan });
    expect(kanaele({ DISCORD_CLIPS_CHANNEL_ID: "123456789012345678" }).clips).toBe("123456789012345678");
  });
});

describe("Kanal-Posts: Lauf", () => {
  function fakeDb() {
    const m = new Map<string, unknown>();
    return {
      m,
      setting: {
        findUnique: async ({ where }: { where: { key: string } }) => (m.has(where.key) ? { key: where.key, value: m.get(where.key) } : null),
        upsert: async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => void m.set(where.key, create.value),
      },
    };
  }
  const daten = (stats: object, neu: object) => async (url: string) =>
    url.includes("/api/stats") ? { werte: stats } : url.includes("/api/neu") ? neu : { tage: [{ datum: "2026-12-07", frei: false, start: "17:30", ende: "22:30", titel: "Test" }] };

  it("erster Lauf: Stand und Clips nur merken, Streamplan posten; danach bearbeiten statt neu", async () => {
    const db = fakeDb();
    const api = { postMessage: vi.fn(async () => "m1"), editMessage: vi.fn(async () => {}) };
    const now = new Date("2026-12-07T01:00:00Z");
    const neu = { clips: [{ id: "c1", url: "https://clips.twitch.tv/c1", titel: "Clip", datum: "2026-12-06" }], shorts: [] };
    // @ts-expect-error – schlanke Test-Doubles
    const log1 = await runKanalPosts(db, api, { now, env: {}, fetcher: daten({ youtubeAbos: 130, twitchFollower: 263 }, neu) });
    expect(log1).toEqual(["Streamplan 2026-12-07 gepostet"]);
    expect(api.postMessage).toHaveBeenCalledTimes(1);

    const neu2 = { clips: [...neu.clips, { id: "c2", url: "https://clips.twitch.tv/c2", titel: "Neu", datum: "2026-12-07" }], shorts: [] };
    // @ts-expect-error – schlanke Test-Doubles
    const log2 = await runKanalPosts(db, api, { now, env: {}, fetcher: daten({ youtubeAbos: 150, twitchFollower: 263 }, neu2) });
    expect(log2).toEqual(["Meilenstein youtube 150", "clip c2"]);
    expect(api.editMessage).not.toHaveBeenCalled(); // Plan unverändert

    const sonntag = new Date("2026-12-13T18:00:00Z");
    // @ts-expect-error – schlanke Test-Doubles
    const log3 = await runKanalPosts(db, api, { now: sonntag, env: {}, fetcher: daten({ youtubeAbos: 150, twitchFollower: 263 }, neu2) });
    expect(log3).toEqual(["Streamplan 2026-12-14 bearbeitet"]);
    expect(api.editMessage).toHaveBeenCalledWith(KANAL_STANDARD.streamplan, "m1", expect.anything());
  });

  it("gelöschte Streamplan-Nachricht wird neu gepostet", async () => {
    const db = fakeDb();
    db.m.set("kanal:streamplan", { woche: "2026-11-30", messageId: "alt", inhalt: "x" });
    db.m.set("kanal:meilensteine:rund", { youtube: 100, twitch: 250 });
    db.m.set("kanal:clips", { ids: [] });
    const weg = Object.assign(new Error("weg"), { kind: "not_found" });
    const api = { postMessage: vi.fn(async () => "neu"), editMessage: vi.fn(async () => { throw weg; }) };
    // @ts-expect-error – schlanke Test-Doubles
    const log = await runKanalPosts(db, api, { now: new Date("2026-12-08T10:00:00Z"), env: {}, fetcher: daten({ youtubeAbos: 130, twitchFollower: 263 }, { clips: [], shorts: [] }) });
    expect(log).toEqual(["Streamplan 2026-12-07 gepostet"]);
    expect((db.m.get("kanal:streamplan") as { messageId: string }).messageId).toBe("neu");
  });

  it("KANAL_POSTS=false schaltet alles ab", async () => {
    // @ts-expect-error – schlanke Test-Doubles
    expect(await runKanalPosts(fakeDb(), {}, { env: { KANAL_POSTS: "false" } })).toEqual([]);
  });
});
