import { describe, expect, it } from "vitest";

import { parseOddsFeed, type RawOddsGame } from "@/lib/odds";

const game = (overrides: Partial<RawOddsGame>): RawOddsGame => ({
  I: 1,
  SI: 85,
  L: "FC 25. 3x3. Ligue de conférence",
  O1: "Anderlecht",
  O2: "Nice",
  O1IMG: ["202109.png"],
  O2IMG: ["2349357.png"],
  S: 1796913300,
  SC: { CPS: "" },
  E: [
    { T: 1, G: 1, C: 2.01 },
    { T: 2, G: 1, C: 7.95 },
    { T: 3, G: 1, C: 2.195 },
    { T: 9, G: 17, P: 7.5, C: 2 },
  ],
  ...overrides,
});

describe("parseOddsFeed", () => {
  it("ne garde que les matchs FIFA 3x3", () => {
    const matches = parseOddsFeed({
      Value: [game({}), game({ I: 2, L: "FC 26. 5x5 Rush. Superleague" }), game({ I: 3, L: "FC25. Penalty" })],
    });
    expect(matches.map((match) => match.id)).toEqual(["1"]);
  });

  it("lit les cotes 1, N et 2 avec les écussons", () => {
    const [match] = parseOddsFeed({ Value: [game({})] });
    expect(match?.odds).toEqual({ home: 2.01, draw: 7.95, away: 2.195 });
    expect(match?.home).toEqual({
      name: "Anderlecht",
      logo: "https://eventsstat.com/sfiles/logo_teams/202109.png",
    });
  });

  it("écarte un match sans les trois cotes", () => {
    expect(parseOddsFeed({ Value: [game({ E: [{ T: 1, G: 1, C: 2.01 }] })] })).toEqual([]);
  });

  it("place les matchs en cours avant les matchs à venir", () => {
    const matches = parseOddsFeed({
      Value: [game({ I: 1, S: 100 }), game({ I: 2, S: 200, SC: { CP: 1, CPS: "1ère mi-temps" } })],
    });
    expect(matches.map((match) => [match.id, match.live])).toEqual([
      ["2", true],
      ["1", false],
    ]);
  });

  it("affiche le score et la minute d'un match en direct", () => {
    const [match] = parseOddsFeed({
      Value: [game({ SC: { CP: 1, CPS: "1ère mi-temps", TS: 119, FS: { S1: 6, S2: 5 } } })],
    });
    expect(match?.score).toEqual({ home: 6, away: 5 });
    expect(match?.minute).toBe(1);
  });

  it("compte zéro but pour l'équipe absente du score en direct", () => {
    const [match] = parseOddsFeed({
      Value: [game({ SC: { CP: 2, CPS: "2ème mi-temps", TS: 4654, FS: { S2: 2 } } })],
    });
    expect(match?.score).toEqual({ home: 0, away: 2 });
    expect(match?.minute).toBe(77);
  });

  it("ne donne ni score ni minute avant le coup d'envoi", () => {
    const [match] = parseOddsFeed({ Value: [game({ SC: { CPS: "", TS: 299, FS: {} } })] });
    expect(match?.live).toBe(false);
    expect(match?.score).toBeNull();
    expect(match?.minute).toBeNull();
  });
});
