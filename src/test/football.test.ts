import { describe, expect, it } from "vitest";

import { parseTournament, type RawTournament } from "@/lib/football";

const raw: RawTournament = {
  SI: 85,
  N: "FC 25. 3x3. Лига Конференций",
  T: [
    ["Ред Булл", "", "10:8", "11:7", "3", "2", "1", "0", "29-18", "7", "202113.png"],
    ["Рома", "8:10", "", "4:6", "3", "1", "0", "2", "20-22", "3", "roma.png"],
    ["Челси", "7:11", "6:4", "", "3", "1", "0", "2", "24-19", "3", "chelsea.png"],
  ],
};

describe("Lecture du tournoi FIFA", () => {
  it("conserve les positions du fournisseur plutôt que d’inventer un départage", () => {
    const sourceOrder: RawTournament = { ...raw, T: [raw.T[2] ?? [], raw.T[0] ?? [], raw.T[1] ?? []] };
    const result = parseTournament(sourceOrder, 265, "2026-12-10T13:00:00.000Z");
    expect(result.teams.map((team) => team.name)).toEqual(["Chelsea", "Red Bull", "AS Roma"]);
  });
  it("lit les sept statistiques placées après la grille de scores", () => {
    const result = parseTournament(raw, 265, "2026-12-10T13:00:00.000Z");
    const leader = result.teams[0];

    expect(leader).toMatchObject({
      name: "Red Bull",
      played: 3,
      wins: 2,
      draws: 1,
      losses: 0,
      goalsFor: 29,
      goalsAgainst: 18,
      points: 7,
      logo: "https://eventsstat.com/sfiles/logo_teams/202113.png",
    });
  });

  it("ne fabrique aucune rencontre lorsque la nouvelle saison est encore vide", () => {
    const emptyRaw: RawTournament = {
      ...raw,
      T: raw.T.map((row) => row.map((cell, index) => index > 0 && index < 4 ? "" : cell)),
    };
    const result = parseTournament(emptyRaw, 266, "2026-12-10T13:00:00.000Z");

    expect(result.matches).toHaveLength(0);
    expect(result.currentSeason).toBe(266);
    expect(result.isArchive).toBe(false);
  });

  it("crée une seule rencontre par paire et conserve le score réel", () => {
    const result = parseTournament(raw, 265, "2026-12-10T13:00:00.000Z");

    expect(result.matches).toHaveLength(3);
    expect(result.matches.map((match) => match.totalGoals)).toEqual([18, 18, 10]);
    const redBullRoma = result.matches.find(
      (match) => match.home.name === "Red Bull" && match.away.name === "AS Roma",
    );
    expect(redBullRoma).toMatchObject({ homeScore: 10, awayScore: 8, result: "home" });
  });
});
