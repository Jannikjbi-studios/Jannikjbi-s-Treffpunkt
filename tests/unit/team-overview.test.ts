import { describe, expect, it } from "vitest";
import { overviewPoints, tokenMatches } from "@/lib/team/overview";
import { buildWhere, parseFilters } from "@/lib/team/queries";

const BASE = "https://portal.jannikjbi.de";
const h = (n: number) => new Date(Date.UTC(2026, 11, 1) + n * 3_600_000);

describe("Team-Übersicht: Token", () => {
  const token = "x".repeat(40);
  it("nur mit passendem Bearer-Token", () => {
    expect(tokenMatches(`Bearer ${token}`, token)).toBe(true);
    expect(tokenMatches(`bearer ${token}`, token)).toBe(true);
    expect(tokenMatches(`Bearer ${token}y`, token)).toBe(false);
    expect(tokenMatches(token, token)).toBe(false);
    expect(tokenMatches(null, token)).toBe(false);
  });
  it("ohne Token in der Env nie", () => {
    expect(tokenMatches("Bearer ", undefined)).toBe(false);
    expect(tokenMatches(`Bearer ${token}`, undefined)).toBe(false);
  });
});

describe("Team-Übersicht: Punkte", () => {
  const now = h(100);
  const pts = overviewPoints(
    [
      { kind: "support", submittedAt: h(90), replied: false },
      { kind: "support", submittedAt: h(10), replied: true },
      { kind: "support", submittedAt: h(60), replied: false },
      { kind: "team", submittedAt: h(99), replied: false },
    ],
    [h(95)],
    BASE,
    now,
  );
  const get = (label: string) => pts.find((p) => p.label === label)!;

  it("offen und ohne Antwort pro Art, ältester und dringend ab 48 h", () => {
    expect(get("Offene Tickets")).toEqual({
      label: "Offene Tickets",
      anzahl: 3,
      href: `${BASE}/team/bewerbungen?art=support&status=SUBMITTED&status=IN_REVIEW&status=INTERVIEW`,
      aeltestesSeit: h(10).toISOString(),
      dringend: true,
    });
    expect(get("Tickets ohne Antwort")).toMatchObject({ anzahl: 2, aeltestesSeit: h(60).toISOString(), dringend: false });
    expect(get("Offene Bewerbungen")).toMatchObject({ anzahl: 1, dringend: false });
    expect(get("Offene Partner-Anfragen")).toMatchObject({ anzahl: 0, aeltestesSeit: null, dringend: false });
    expect(get("Offene Anträge").anzahl).toBe(0);
    expect(get("Ungelesene Antworten von Antragstellern")).toMatchObject({ anzahl: 1, href: `${BASE}/team/bewerbungen?flag=antwort` });
    expect(get("Offene Stream-Partner-Anfragen")).toMatchObject({ anzahl: 0, href: `${BASE}/team/bewerbungen?art=stream&status=SUBMITTED&status=IN_REVIEW&status=INTERVIEW` });
    expect(pts).toHaveLength(11);
  });

  it("enthält nur Zahlen, Links und Zeiten", () => {
    for (const p of pts) expect(Object.keys(p).sort()).toEqual(["aeltestesSeit", "anzahl", "dringend", "href", "label"]);
  });
});

describe("Bewerbungsliste: Filter nach Art", () => {
  it("filtert über den Typ der Stelle; Team schließt die anderen Arten aus", () => {
    expect(buildWhere(parseFilters({ art: "support" })).position).toEqual({ type: { key: "support" } });
    expect(buildWhere(parseFilters({ art: "team", position: "stream-mod" })).position).toEqual({
      slug: "stream-mod",
      type: { key: { notIn: ["partner", "stream", "promo", "support"] } },
    });
    expect(parseFilters({ art: "quatsch" }).art).toBeUndefined();
  });
});
