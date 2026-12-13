export interface RawOddsEvent {
  T?: number;
  G?: number;
  C?: number;
  P?: number;
}

export interface RawOddsGame {
  I?: number;
  SI?: number;
  L?: string;
  O1?: string;
  O2?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  S?: number;
  SC?: { CP?: number; CPS?: string; TS?: number; FS?: { S1?: number; S2?: number } };
  E?: RawOddsEvent[];
}

export interface RawOddsFeed {
  Success?: boolean;
  Value?: RawOddsGame[];
}

export interface OddsTeam {
  name: string;
  logo: string;
}

export interface OddsMatch {
  id: string;
  league: string;
  home: OddsTeam;
  away: OddsTeam;
  kickoff: string;
  live: boolean;
  period: string;
  /** Current score and elapsed minute, only while the match is being played. */
  score: { home: number; away: number } | null;
  minute: number | null;
  odds: { home: number; draw: number; away: number };
  /** Every option the feed offers for this match, grouped by family in a fixed order. */
  options: MatchOption[];
}

export type OptionFamily = "result" | "double" | "handicap" | "total" | "homeTotal" | "awayTotal";
export type OptionPick =
  | "home" | "draw" | "away"
  | "homeOrDraw" | "homeOrAway" | "drawOrAway"
  | "over" | "under";

export interface MatchOption {
  id: string;
  family: OptionFamily;
  pick: OptionPick;
  /** Goal line or handicap; null for options without one. */
  line: number | null;
  odd: number;
  label: string;
}

export const OPTION_FAMILIES: { id: OptionFamily; label: string }[] = [
  { id: "result", label: "Résultat du match" },
  { id: "double", label: "Double chance" },
  { id: "handicap", label: "Handicap" },
  { id: "total", label: "Total de buts" },
  { id: "homeTotal", label: "Buts de l’équipe 1" },
  { id: "awayTotal", label: "Buts de l’équipe 2" },
];

// Feed outcome type -> market group and meaning. Groups 15 and 62 carry the
// individual totals of team 1 and team 2 (their lines are half the match total).
const OPTION_TYPES: Record<number, { group: number; family: OptionFamily; pick: OptionPick }> = {
  1: { group: 1, family: "result", pick: "home" },
  2: { group: 1, family: "result", pick: "draw" },
  3: { group: 1, family: "result", pick: "away" },
  4: { group: 8, family: "double", pick: "homeOrDraw" },
  5: { group: 8, family: "double", pick: "homeOrAway" },
  6: { group: 8, family: "double", pick: "drawOrAway" },
  7: { group: 2, family: "handicap", pick: "home" },
  8: { group: 2, family: "handicap", pick: "away" },
  9: { group: 17, family: "total", pick: "over" },
  10: { group: 17, family: "total", pick: "under" },
  11: { group: 15, family: "homeTotal", pick: "over" },
  12: { group: 15, family: "homeTotal", pick: "under" },
  13: { group: 62, family: "awayTotal", pick: "over" },
  14: { group: 62, family: "awayTotal", pick: "under" },
};

export function formatLine(line: number, signed = false) {
  const text = String(Math.abs(line)).replace(".", ",");
  if (line < 0) return `−${text}`;
  return signed && line > 0 ? `+${text}` : text;
}

function optionLabel(family: OptionFamily, pick: OptionPick, line: number | null, home: string, away: string) {
  if (family === "result") return pick === "home" ? `Victoire ${home}` : pick === "away" ? `Victoire ${away}` : "Match nul";
  if (family === "double") return pick === "homeOrDraw" ? `${home} ou nul` : pick === "drawOrAway" ? `Nul ou ${away}` : `${home} ou ${away}`;
  if (family === "handicap") return `${pick === "home" ? home : away} (${formatLine(line ?? 0, true)})`;
  const side = pick === "over" ? "Plus de" : "Moins de";
  const goals = `${side} ${formatLine(line ?? 0)} buts`;
  return family === "total" ? goals : `${family === "homeTotal" ? home : away} : ${goals.toLowerCase()}`;
}

/** Reads every known option of a game; unknown or malformed entries are ignored, never guessed. */
export function parseOptions(events: RawOddsEvent[], home: string, away: string): MatchOption[] {
  const options = new Map<string, MatchOption & { order: number }>();
  for (const event of events) {
    const spec = event.T === undefined ? undefined : OPTION_TYPES[event.T];
    if (!spec || event.G !== spec.group || typeof event.C !== "number" || event.C <= 1) continue;
    const needsLine = spec.family !== "result" && spec.family !== "double";
    // The feed leaves the line out when a handicap is exactly zero.
    const line = needsLine ? (event.P ?? (spec.family === "handicap" ? 0 : undefined)) : null;
    if (line === undefined || (!needsLine && event.P !== undefined)) continue;
    const id = `${spec.group}-${event.T}-${line ?? ""}`;
    if (options.has(id)) continue;
    options.set(id, {
      id, family: spec.family, pick: spec.pick, line, odd: event.C,
      label: optionLabel(spec.family, spec.pick, line, home, away),
      order: (event.T ?? 0) * 1000 + (line ?? 0),
    });
  }
  return [...options.values()].sort((a, b) => a.order - b.order).map(({ order: _order, ...option }) => option);
}

const LOGO_ROOT = "https://eventsstat.com/sfiles/logo_teams/";
const FIFA_SPORT_ID = 85;
// Market group 1 is the match result: type 1 = home, 2 = draw, 3 = away.
const RESULT_GROUP = 1;

function team(name: string, images: string[] | undefined): OddsTeam {
  const file = images?.[0];
  return { name: name.trim(), logo: file ? `${LOGO_ROOT}${encodeURIComponent(file)}` : "" };
}

function resultOdd(events: RawOddsEvent[], type: number) {
  const event = events.find((item) => item.G === RESULT_GROUP && item.T === type && item.P === undefined);
  return typeof event?.C === "number" && event.C > 1 ? event.C : undefined;
}

/** Keeps only FIFA 3x3 games that carry the three match-result odds. */
export function parseOddsFeed(raw: RawOddsFeed): OddsMatch[] {
  const matches: OddsMatch[] = [];
  for (const game of raw.Value ?? []) {
    if (game.SI !== FIFA_SPORT_ID || !/3\s*x\s*3/i.test(game.L ?? "")) continue;
    if (!game.I || !game.O1 || !game.O2 || !game.S) continue;
    const events = game.E ?? [];
    const home = resultOdd(events, 1);
    const draw = resultOdd(events, 2);
    const away = resultOdd(events, 3);
    if (home === undefined || draw === undefined || away === undefined) continue;
    const period = game.SC?.CPS?.trim() ?? "";
    const full = game.SC?.FS;
    // The feed omits a side's goals while it is still at zero.
    const live =
      (game.SC?.CP ?? 0) > 0 || period !== "" || full?.S1 !== undefined || full?.S2 !== undefined;
    // Before kickoff TS counts down to the start, so it is a minute only once live.
    const elapsed = game.SC?.TS;
    matches.push({
      id: String(game.I),
      league: (game.L ?? "").trim(),
      home: team(game.O1, game.O1IMG),
      away: team(game.O2, game.O2IMG),
      kickoff: new Date(game.S * 1000).toISOString(),
      live,
      period,
      score: live ? { home: full?.S1 ?? 0, away: full?.S2 ?? 0 } : null,
      minute: live && typeof elapsed === "number" && elapsed >= 0 ? Math.floor(elapsed / 60) : null,
      odds: { home, draw, away },
      options: parseOptions(events, game.O1.trim(), game.O2.trim()),
    });
  }
  return matches.sort(
    (a, b) => Number(b.live) - Number(a.live) || a.kickoff.localeCompare(b.kickoff),
  );
}

export interface RawGameDetail {
  Success?: boolean;
  Value?: { O1?: string; O2?: string; E?: RawOddsEvent[]; GE?: { E?: RawOddsEvent[][] }[] };
}

/** Options of one game's own feed: every line of the known families, not only the main one. */
export function parseGameOptions(raw: RawGameDetail): MatchOption[] {
  const game = raw.Value;
  if (!game?.O1 || !game.O2) return [];
  const grouped = (game.GE ?? []).flatMap((group) => (group.E ?? []).flat());
  return parseOptions(grouped.length ? grouped : (game.E ?? []), game.O1.trim(), game.O2.trim());
}
