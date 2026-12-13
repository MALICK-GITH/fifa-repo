import type { Team, TournamentData } from "./football";
import type { MatchOption, OddsMatch } from "./odds";

const aliases: Record<string, string> = {
  roma: "asroma", basel: "fcbale", lille: "losclille", nice: "ogcnice",
  braga: "scbraga", hearts: "heartofmidlothian", az: "azalkmaar",
  eintracht: "eintrachtfrancfort", eintrachtfrankfurt: "eintrachtfrancfort", olympiacos: "olympiakos",
};
function key(name: string) {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return aliases[normalized] ?? normalized;
}

export function findStanding(teams: Team[], name: string) {
  const wanted = key(name);
  const exact = teams.filter((team) => key(team.name) === wanted);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  // The odds feed shortens names ("Celta" for "Celta Vigo"): accept a partial name only when one team fits.
  const partial = wanted.length < 3 ? [] : teams.filter((team) => key(team.name).includes(wanted) || wanted.includes(key(team.name)));
  return partial.length === 1 ? partial[0] : undefined;
}

export type MatchForecast =
  | { available: false; reason: string }
  | { available: true; home: Team; away: Team; expectedHome: number; expectedAway: number };

/** Table-derived Elo equivalent, not chronological Elo: two neutral pseudo-games smooth small samples. */
export function standingElo(team: Team): number {
  const score = (team.wins + team.draws * 0.5 + 1) / (team.played + 2);
  const bounded = Math.max(0.01, Math.min(0.99, score));
  return 1500 + 400 * Math.log10(bounded / (1 - bounded));
}

export function eloExpectedScore(home: Team, away: Team): number {
  return 1 / (1 + 10 ** ((standingElo(away) - standingElo(home)) / 400));
}

/**
 * Expected goals of each side, read from the standings table alone: a side's goals scored
 * per match, scaled by opponent concessions. Blend the goal share equally with the table-derived
 * Elo expected score, preserving the total expected goals. No random draw or invented chronology.
 * Odds, live scores and other competitions never enter the calculation.
 */
export function forecastMatch(match: OddsMatch, tournament: TournamentData | null): MatchForecast {
  if (!tournament || !/conf[eé]rence/i.test(match.league) || !/conf[eé]rence/i.test(tournament.name)) {
    return { available: false, reason: "Le classement de cette compétition n’est pas disponible. Aucune autre ligue n’est utilisée à sa place." };
  }
  if (match.live) {
    return { available: false, reason: "Le match est en cours : le classement ignore le score actuel, donc aucun choix n’est évalué en direct." };
  }
  const home = findStanding(tournament.teams, match.home.name);
  const away = findStanding(tournament.teams, match.away.name);
  if (!home || !away || home.played < 1 || away.played < 1) {
    return { available: false, reason: "Les deux équipes doivent être identifiées dans le classement actuel et avoir joué au moins un match." };
  }
  const played = tournament.teams.reduce((sum, team) => sum + team.played, 0);
  const average = played > 0 ? tournament.teams.reduce((sum, team) => sum + team.goalsFor, 0) / played : 0;
  if (!(average > 0)) return { available: false, reason: "Le classement ne contient encore aucun but." };
  const baseHome = (home.goalsFor / home.played) * (away.goalsAgainst / away.played) / average;
  const baseAway = (away.goalsFor / away.played) * (home.goalsAgainst / home.played) / average;
  const total = baseHome + baseAway;
  const share = total > 0 ? (baseHome / total + eloExpectedScore(home, away)) / 2 : 0.5;
  return {
    available: true, home, away,
    expectedHome: total * share,
    expectedAway: total * (1 - share),
  };
}

const MAX_GOALS = 40;
function poisson(mean: number) {
  const values = [Math.exp(-mean)];
  for (let goals = 1; goals <= MAX_GOALS; goals++) values.push((values[goals - 1] ?? 0) * mean / goals);
  return values;
}

/** Positive when the option wins at this score, negative when it loses, zero when refunded. */
function settle(option: MatchOption, line: number, h: number, a: number) {
  const yes = (condition: boolean) => (condition ? 1 : -1);
  switch (option.family) {
    case "result": return yes(option.pick === "home" ? h > a : option.pick === "away" ? a > h : h === a);
    case "double": return yes(option.pick === "homeOrDraw" ? h >= a : option.pick === "drawOrAway" ? a >= h : h !== a);
    case "handicap": return (option.pick === "home" ? h - a : a - h) + line;
    case "total": return option.pick === "over" ? h + a - line : line - h - a;
    case "homeTotal": return option.pick === "over" ? h - line : line - h;
    case "awayTotal": return option.pick === "over" ? a - line : line - a;
  }
}

/**
 * Chance that an option wins, from independent Poisson goal counts around the table's
 * expected goals. Refunded scores are left out. Uncalibrated: an estimate, never a guarantee.
 */
export function optionProbability(option: MatchOption, expectedHome: number, expectedAway: number): number | null {
  const home = poisson(expectedHome);
  const away = poisson(expectedAway);
  const line = option.line ?? 0;
  // A quarter line is half the stake on each neighbouring half line.
  const lines = Math.abs(line * 4) % 2 === 1 ? [line - 0.25, line + 0.25] : [line];
  let total = 0;
  for (const current of lines) {
    let win = 0;
    let lose = 0;
    home.forEach((weightHome, h) => away.forEach((weightAway, a) => {
      const value = settle(option, current, h, a);
      if (value > 0) win += weightHome * weightAway;
      else if (value < 0) lose += weightHome * weightAway;
    }));
    if (win + lose <= 0) return null;
    total += win / (win + lose);
  }
  return total / lines.length;
}

/** Options paying less than this are left out of suggestions and automatic coupons. */
export const AUTO_MIN_ODD = 1.2;
/** A choice is suggested only when the table makes it more likely than not. */
export const MIN_PROBABILITY = 0.5;

export interface CouponPick {
  match: OddsMatch;
  option: MatchOption;
  /** Estimated chance of winning, from the standings table only. */
  probability: number;
}

/** Only the most likely eligible option across all families. Nothing without the table. */
export function suggestedOptions(match: OddsMatch, tournament: TournamentData | null): CouponPick[] {
  const forecast = forecastMatch(match, tournament);
  if (!forecast.available) return [];
  let best: CouponPick | undefined;
  for (const option of match.options) {
    if (!Number.isFinite(option.odd) || option.odd < AUTO_MIN_ODD) continue;
    const probability = optionProbability(option, forecast.expectedHome, forecast.expectedAway);
    if (probability === null || probability < MIN_PROBABILITY) continue;
    if (!best || probability > best.probability || (probability === best.probability && option.id.localeCompare(best.option.id) < 0)) {
      best = { match, option, probability };
    }
  }
  return best ? [best] : [];
}

/** One option per match, the most likely first, bounded by the requested count. */
export function buildAutoCoupon(matches: OddsMatch[], tournament: TournamentData | null, count: number): CouponPick[] {
  const picks: CouponPick[] = [];
  const seen = new Set<string>();
  for (const match of matches) {
    if (seen.has(match.id)) continue;
    seen.add(match.id);
    const best = suggestedOptions(match, tournament)[0];
    if (best) picks.push(best);
  }
  return picks.sort((a, b) => b.probability - a.probability).slice(0, Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0);
}
