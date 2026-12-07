import { describe, expect, it, vi } from "vitest";
import { clipNachricht, kanaele, meilensteinPost, neueEintraege, planWoche, runKanalPosts, streamplanNachricht, KANAL_STANDARD } from "@/lib/kanal/posts";

describe("Kanal-Posts: Meilensteine", () => {
  it("erster Lauf kündigt den aktuellen Stand an", () => {
    expect(meilensteinPost(undefined, 130, 30)).toEqual({ posten: 130, merken: 120 });
  });
  it("neuer voller Schritt wird angekündigt, sonst nichts", () => {
    expect(meilensteinPost(120, 149, 30)).toEqual({ posten: null, merken: 120 });
    expect(meilensteinPost(120, 150, 30)).toEqual({ posten: 150, merken: 150 });
  });
  it("bei einem Sprung nur der höchste Schritt, bei Rückgang nichts", () => {
    expect(meilensteinPost(120, 215, 30)).toEqual({ posten: 210, merken: 210 });
    expect(meilensteinPost(150, 140, 30)).toEqual({ posten: null, merken: 150 });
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

  it("erster Lauf: Stand ankündigen, Clips nur merken, Streamplan posten; danach bearbeiten statt neu", async () => {
    const db = fakeDb();
    const api = { postMessage: vi.fn(async () => "m1"), editMessage: vi.fn(async () => {}) };
    const now = new Date("2026-12-07T01:00:00Z");
    const neu = { clips: [{ id: "c1", url: "https://clips.twitch.tv/c1", titel: "Clip", datum: "2026-12-06" }], shorts: [] };
    // @ts-expect-error – schlanke Test-Doubles
    const log1 = await runKanalPosts(db, api, { now, env: {}, fetcher: daten({ youtubeAbos: 130, twitchFollower: 263 }, neu) });
    expect(log1).toEqual(["Meilenstein youtube 130", "Meilenstein twitch 263", "Streamplan 2026-12-07 gepostet"]);
    expect(api.postMessage).toHaveBeenCalledTimes(3);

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
    db.m.set("kanal:meilensteine", { youtube: 120, twitch: 240 });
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
