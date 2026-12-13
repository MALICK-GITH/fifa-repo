export interface RawTournament {
  SI: number;
  N: string;
  T: string[][];
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  logo: string;
}

export interface FootballMatch {
  id: string;
  home: Team;
  away: Team;
  homeScore: number;
  awayScore: number;
  totalGoals: number;
  result: "home" | "away" | "draw";
}

export interface TournamentData {
  name: string;
  sourceName: string;
  season: number;
  currentSeason: number;
  isArchive: boolean;
  teams: Team[];
  matches: FootballMatch[];
  updatedAt: string;
}

const teamNames: Record<string, string> = {
  "Ред Булл": "Red Bull",
  Андерлехт: "Anderlecht",
  Рома: "AS Roma",
  Фенербахче: "Fenerbahçe",
  Олимпиакос: "Olympiakos",
  Вильярреал: "Villarreal",
  Базель: "FC Bâle",
  "Вест Хэм Юнайтед": "West Ham United",
  Брага: "SC Braga",
  Лилль: "LOSC Lille",
  Сельта: "Celta Vigo",
  Челси: "Chelsea",
  Айнтрахт: "Eintracht Francfort",
  Ницца: "OGC Nice",
  Фиорентина: "Fiorentina",
  "Боруссия Мёнхенгладбах": "Borussia Mönchengladbach",
  Хартс: "Heart of Midlothian",
  АЗ: "AZ Alkmaar",
};

function toNumber(value: string | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function shortName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .slice(0, 3)
    .toUpperCase();
}

export function parseTournament(
  raw: RawTournament,
  season: number,
  updatedAt: string,
): TournamentData {
  if (!Array.isArray(raw.T) || raw.T.length === 0) {
    throw new Error("Le tournoi ne contient aucune équipe.");
  }

  const teams: Team[] = raw.T.map((row, index) => {
    // The seven aggregate fields always follow the square results matrix.
    const statsOffset = row.length - 7;
    const sourceName = row[0] ?? `Équipe ${index + 1}`;
    const name = teamNames[sourceName] ?? sourceName;
    const goals = (row[statsOffset + 4] ?? "0-0").split("-");
    const logoFile = row[statsOffset + 6] ?? "";

    return {
      id: `${index}-${name}`,
      name,
      shortName: shortName(name),
      played: toNumber(row[statsOffset]),
      wins: toNumber(row[statsOffset + 1]),
      draws: toNumber(row[statsOffset + 2]),
      losses: toNumber(row[statsOffset + 3]),
      goalsFor: toNumber(goals[0]),
      goalsAgainst: toNumber(goals[1]),
      points: toNumber(row[statsOffset + 5]),
      logo: logoFile
        ? `https://eventsstat.com/sfiles/logo_teams/${encodeURIComponent(logoFile)}`
        : "",
    };
  });

  const matches: FootballMatch[] = [];
  raw.T.forEach((row, homeIndex) => {
    for (let awayIndex = homeIndex + 1; awayIndex < teams.length; awayIndex += 1) {
      const score = row[awayIndex + 1] ?? "";
      const scoreMatch = /^(\d+):(\d+)$/.exec(score);
      const home = teams[homeIndex];
      const away = teams[awayIndex];
      if (!scoreMatch || !home || !away) continue;

      const homeScore = toNumber(scoreMatch[1]);
      const awayScore = toNumber(scoreMatch[2]);
      matches.push({
        id: `${homeIndex}-${awayIndex}-${homeScore}-${awayScore}`,
        home,
        away,
        homeScore,
        awayScore,
        totalGoals: homeScore + awayScore,
        result: homeScore === awayScore ? "draw" : homeScore > awayScore ? "home" : "away",
      });
    }
  });

  // Keep the provider's positions, including its own tie-break rules.
  matches.sort(
    (a, b) => b.totalGoals - a.totalGoals || a.home.name.localeCompare(b.home.name),
  );

  return {
    name: raw.N.includes("Лига Конференций")
      ? "FC 25 · 3x3 · Ligue des Conférences"
      : raw.N,
    sourceName: raw.N,
    season,
    currentSeason: season,
    isArchive: false,
    teams,
    matches,
    updatedAt,
  };
}
