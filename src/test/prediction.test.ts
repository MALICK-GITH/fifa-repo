import { describe, expect, it } from "vitest";
import { parseTournament } from "@/lib/football";
import { parseOptions, type OddsMatch } from "@/lib/odds";
import { eloExpectedScore, standingElo, findStanding, forecastMatch, optionProbability, suggestedOptions } from "@/lib/prediction";

const tournament = parseTournament({ SI: 85, N: "FC 25. 3x3. Лига Конференций", T: [
  ["Рома", "", "", "10", "6", "0", "4", "50-40", "18", ""],
  ["Челси", "", "", "10", "4", "0", "6", "40-50", "12", ""],
] }, 265, "2026-12-11T14:00:00Z");
const match: OddsMatch = { id: "1", league: "FC 25. 3x3. Ligue de conférence", home: { name: "Roma", logo: "" }, away: { name: "Chelsea", logo: "" }, kickoff: "2026-12-11T15:00:00Z", live: false, period: "", minute: null, score: null, odds: { home: 3, draw: 5, away: 2 }, options: parseOptions([
  { G: 1, T: 1, C: 3 }, { G: 1, T: 2, C: 5 }, { G: 1, T: 3, C: 2 },
  { G: 15, T: 11, P: 3.5, C: 1.3 }, { G: 15, T: 12, P: 3.5, C: 3 }, { G: 2, T: 7, P: 0, C: 1.5 },
], "Roma", "Chelsea") };
const option = (id: string) => match.options.find((item) => item.id === id)!;

describe("Prédiction fondée sur le classement", () => {
  it("reconnaît le nom abrégé Eintracht du flux de cotes", () => {
    const team = { ...tournament.teams[0]!, name: "Eintracht Francfort" };
    expect(findStanding([team], "Eintracht")).toEqual(team);
    expect(findStanding([team, team], "Eintracht")).toBeUndefined();
  });
  it("reconnaît un nom raccourci seulement s’il désigne une seule équipe du tableau", () => {
    const base = tournament.teams[0]!;
    const teams = [{ ...base, name: "Celta Vigo" }, { ...base, name: "FC Bâle" }, { ...base, name: "Borussia Dortmund" }, { ...base, name: "Borussia Mönchengladbach" }];
    expect(findStanding(teams, "Celta")?.name).toBe("Celta Vigo");
    expect(findStanding(teams, "Bâle")?.name).toBe("FC Bâle");
    expect(findStanding(teams, "Borussia")).toBeUndefined();
  });
  it("calcule les buts attendus avec les seules statistiques du tableau", () => {
    // Base goals 25/4.5 and 16/4.5; Elo scores 7/12 and 5/12 give a matchup share 49/74.
    const forecast = forecastMatch(match, tournament);
    if (!forecast.available) throw new Error(forecast.reason);
    expect(forecast.expectedHome).toBeCloseTo((25 / 4.5 + (41 / 4.5) * (49 / 74)) / 2);
    expect(forecast.expectedHome + forecast.expectedAway).toBeCloseTo(41 / 4.5);
  });
  it("estime Elo depuis victoires et nuls, avec un ajustement symétrique sans hasard", () => {
    const home = tournament.teams[0]!;
    const away = tournament.teams[1]!;
    expect(standingElo(home)).toBeCloseTo(1500 + 400 * Math.log10(7 / 5));
    expect(eloExpectedScore(home, away)).toBeCloseTo(49 / 74);
    expect(eloExpectedScore(home, away) + eloExpectedScore(away, home)).toBeCloseTo(1);
    expect(eloExpectedScore(home, home)).toBe(0.5);
    expect(standingElo({ ...home, wins: 4, draws: 4 })).toBe(standingElo(home));
    expect(forecastMatch(match, tournament)).toEqual(forecastMatch(match, tournament));
    const reverse = forecastMatch({ ...match, home: match.away, away: match.home }, tournament);
    const forward = forecastMatch(match, tournament);
    if (!reverse.available || !forward.available) throw new Error("Missing forecast");
    expect(reverse.expectedHome).toBeCloseTo(forward.expectedAway);
  });
  it("donne à chaque choix une probabilité issue de ces buts attendus", () => {
    const [home, draw, away] = ["1-1-", "1-2-", "1-3-"].map((id) => optionProbability(option(id), 25 / 4.5, 16 / 4.5) ?? 0);
    expect(home! + draw! + away!).toBeCloseTo(1);
    expect(home!).toBeGreaterThan(away!);
    const mean = 25 / 4.5;
    const underFour = Math.exp(-mean) * (1 + mean + mean ** 2 / 2 + mean ** 3 / 6);
    expect(optionProbability(option("15-11-3.5"), mean, 16 / 4.5)).toBeCloseTo(1 - underFour);
    expect(optionProbability(option("15-12-3.5"), mean, 16 / 4.5)).toBeCloseTo(underFour);
    // Handicap 0 : le nul est remboursé, donc écarté du calcul.
    expect(optionProbability(option("2-7-0"), mean, 16 / 4.5)).toBeCloseTo(home! / (home! + away!));
  });
  it("ne tient aucun compte des cotes pour choisir", () => {
    const flipped = { ...match, options: match.options.map((item) => ({ ...item, odd: item.odd === 1.3 ? 3 : item.odd === 3 ? 1.3 : item.odd })) };
    expect(suggestedOptions(flipped, tournament).map((pick) => [pick.option.id, pick.probability]))
      .toEqual(suggestedOptions(match, tournament).map((pick) => [pick.option.id, pick.probability]));
  });
  it("ne propose rien sans tableau, sans équipe identifiée, en direct ou pour une autre compétition", () => {
    expect(suggestedOptions(match, null)).toEqual([]);
    expect(suggestedOptions({ ...match, home: { name: "Inconnue", logo: "" } }, tournament)).toEqual([]);
    expect(suggestedOptions({ ...match, live: true }, tournament)).toEqual([]);
    expect(suggestedOptions({ ...match, league: "FC 25. 3x3. Premier League" }, tournament)).toEqual([]);
    expect(suggestedOptions(match, { ...tournament, teams: tournament.teams.map((team) => ({ ...team, played: 0 })) })).toEqual([]);
  });
  it("propose un seul meilleur choix parmi toutes les familles évaluables", () => {
    const picks = suggestedOptions(match, tournament);
    expect(picks.map((pick) => pick.option.label)).toEqual(["Roma : plus de 3,5 buts"]);
    const forecast = forecastMatch(match, tournament);
    if (!forecast.available) throw new Error(forecast.reason);
    const probabilities = match.options.filter((item) => item.odd >= 1.2)
      .map((item) => optionProbability(item, forecast.expectedHome, forecast.expectedAway) ?? 0);
    expect(picks[0]?.probability).toBe(Math.max(...probabilities));
    expect(suggestedOptions({ ...match, options: [...match.options].reverse() }, tournament).map(({ option, probability }) => ({ option, probability })))
      .toEqual(picks.map(({ option, probability }) => ({ option, probability })));
  });
  it("départage des options de même probabilité de façon déterministe", () => {
    const base = option("15-11-3.5");
    const tied = { ...match, options: [{ ...base, id: "z" }, { ...base, id: "a" }] };
    expect(suggestedOptions(tied, tournament).map((pick) => pick.option.id)).toEqual(["a"]);
    expect(suggestedOptions({ ...tied, options: [...tied.options].reverse() }, tournament).map((pick) => pick.option.id)).toEqual(["a"]);
  });
});
