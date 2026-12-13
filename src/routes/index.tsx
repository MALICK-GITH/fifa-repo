import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {
  ArrowUpRight,
  Gamepad2,
  Goal,
  ListOrdered,
  RefreshCw,
  Search,
  Ticket,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { TeamLogo } from "@/components/team-logo";
import { tournamentQueryOptions } from "@/lib/football.query";
import type { Team } from "@/lib/football";
import { type OddsResponse } from "@/lib/odds.functions";
import { oddsQueryOptions } from "@/lib/odds.query";
import type { OddsMatch, OddsTeam } from "@/lib/odds";
import { cn } from "@/lib/utils";

const views = [
  { id: "matchs", label: "Match", icon: Goal },
  { id: "classement", label: "Classement", icon: ListOrdered },
] as const;

type View = (typeof views)[number]["id"];

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { vue: View; q: string } => ({
    vue: ["matchs", "classement"].includes(String(search["vue"]))
      ? (String(search["vue"]) as View)
      : "matchs",
    q: typeof search["q"] === "string" ? search["q"].slice(0, 60) : "",
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(tournamentQueryOptions),
      // Reuse the just-rendered SSR snapshot during hydration only. The query itself
      // remains immediately stale and resumes its ten-second live refresh afterwards.
      context.queryClient.ensureQueryData({ ...oddsQueryOptions, staleTime: 5_000 }),
    ]),
  head: () => ({
    meta: [
      { title: "Foot Tv — Matchs FIFA 3x3, cotes et classement" },
      {
        name: "description",
        content:
          "Consultez les matchs FIFA 3x3 avec leurs cotes et le classement complet avec les écussons des équipes.",
      },
      { property: "og:title", content: "Foot Tv — Matchs FIFA 3x3, cotes et classement" },
      {
        property: "og:description",
        content: "Les matchs FIFA 3x3 avec leurs cotes et le classement du tournoi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FootTvPage,
  pendingComponent: PageSkeleton,
  errorComponent: RouteError,
  notFoundComponent: () => <p className="p-8">Tournoi introuvable.</p>,
});

function FootTvPage() {
  const { vue, q } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const { data: response, refetch: refetchTournament, isRefetching: isRefetchingTournament } =
    useSuspenseQuery(tournamentQueryOptions);
  const { data: odds, refetch: refetchOdds, isRefetching: isRefetchingOdds } =
    useSuspenseQuery(oddsQueryOptions);
  const isRefetching = isRefetchingTournament || isRefetchingOdds;
  const refetch = () => Promise.all([refetchTournament(), refetchOdds()]);

  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      <main className="page-shell pb-8 pt-3 md:pt-6">
        <h1 className="sr-only">Foot Tv — Matchs FIFA 3x3, cotes et classement</h1>

        <section className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <nav className="ios-segments grid grid-cols-3 rounded-lg bg-muted p-1" aria-label="Vues du tournoi">
            {views.map(({ id, label, icon: Icon }) => (
              <Link
                key={id}
                to="/"
                search={{ vue: id, q: "" }}
                aria-current={vue === id ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-semibold transition-all sm:px-4 sm:text-xs",
                  vue === id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </Link>
            ))}
            <Link
              to="/coupons"
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-semibold text-muted-foreground transition-all hover:bg-muted hover:text-foreground sm:px-4 sm:text-xs"
            >
              <Ticket className="h-3.5 w-3.5 shrink-0" />
              <span>Coupons</span>
            </Link>
          </nav>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:w-80">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(event) => {
                void navigate({ search: (previous) => ({ ...previous, q: event.target.value }), replace: true });
              }}
              placeholder="Rechercher une équipe"
              aria-label="Rechercher une équipe"
              className="h-11 w-full rounded-xl border border-transparent bg-muted pl-11 pr-10 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:ring-2 focus:ring-primary/10"
            />
            {q && (
              <Button variant="ghost"
                type="button"
                onClick={() => void navigate({ search: (previous) => ({ ...previous, q: "" }), replace: true })}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
                aria-label="Effacer la recherche"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
            <Button
              variant="ghost"
              type="button"
              onClick={() => void refetch()}
              disabled={isRefetching}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-secondary-foreground transition-colors hover:text-primary disabled:opacity-60"
              aria-label="Actualiser les données du tournoi"
            >
              <RefreshCw className={cn("h-4 w-4", isRefetching && "animate-spin")} />
            </Button>
          </div>
        </section>

        <section className="mt-4">
          {vue === "matchs" && (
            <MatchesView odds={odds} query={q} />
          )}
          {vue === "classement" && (
            response.ok
              ? <StandingsView teams={response.data.teams} query={q} />
              : <StandingsUnavailable message={response.error} />
          )}
        </section>
      </main>

      <footer className="border-t border-border/70">
        <div className="page-shell flex flex-col gap-2 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Foot Tv · Matchs FIFA 3x3, cotes et classement.</p>
          <a
            href="https://eventsstat.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-primary"
          >
            Source des données : EventsStat <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </footer>
    </div>
  );
}

function MatchesView({ odds, query }: { odds: OddsResponse; query: string }) {
  if (!odds.ok) {
    return (
      <div className="panel flex flex-col items-center px-5 py-14 text-center">
        <Gamepad2 className="h-7 w-7 text-muted-foreground" />
        <h2 className="mt-3 font-display text-xl font-semibold">Cotes indisponibles</h2>
        <p className="mt-1 text-xs text-muted-foreground">{odds.error}</p>
      </div>
    );
  }

  const normalizedQuery = normalize(query);
  const filtered = odds.matches.filter(
    (match) =>
      !normalizedQuery ||
      normalize(`${match.home.name} ${match.away.name}`).includes(normalizedQuery),
  );

  if (!odds.matches.length) {
    return (
      <div className="panel flex flex-col items-center px-5 py-14 text-center">
        <Gamepad2 className="h-7 w-7 text-muted-foreground" />
        <h2 className="mt-3 font-display text-xl font-semibold">Aucun match FIFA 3x3 pour le moment</h2>
        <p className="mt-1 text-xs text-muted-foreground">Les prochains matchs apparaîtront ici avec leurs cotes.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="sr-only">Matchs FIFA 3x3 et cotes</h2>
      {filtered.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      ) : (
        <EmptySearch />
      )}
    </div>
  );
}

function MatchCard({ match }: { match: OddsMatch }) {
  return (
    <article className="match-card rounded-2xl bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[11px] font-medium text-muted-foreground">
        <span className="truncate">{match.league}</span>
        {match.live ? (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            {match.minute !== null ? (
              <span className="tabular-nums" aria-label={`${match.minute}e minute`}>{match.minute}′</span>
            ) : null}
            <span>{match.period || "En cours"}</span>
          </span>
        ) : (
          <time dateTime={match.kickoff} suppressHydrationWarning className="shrink-0 rounded-full bg-muted px-2.5 py-1 font-semibold text-foreground">
            {formatKickoff(match.kickoff)}
          </time>
        )}
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
        <MatchTeam team={match.home} />
        {match.score ? (
          <p
            className="pt-2 text-2xl font-bold tabular-nums text-foreground"
            aria-label={`Score : ${match.home.name} ${match.score.home}, ${match.away.name} ${match.score.away}`}
          >
            {match.score.home}<span className="px-1 text-muted-foreground">:</span>{match.score.away}
          </p>
        ) : (
          <span className="pt-4 text-xs font-semibold text-muted-foreground">vs</span>
        )}
        <MatchTeam team={match.away} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Odd label="1" hint={`Victoire ${match.home.name}`} value={match.odds.home} />
        <Odd label="N" hint="Match nul" value={match.odds.draw} />
        <Odd label="2" hint={`Victoire ${match.away.name}`} value={match.odds.away} />
      </dl>
      {!match.live && <Link
        to="/prediction/$matchId"
        params={{ matchId: match.id }}
        className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Prédiction <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </Link>}
    </article>
  );
}

function Odd({ label, hint, value }: { label: string; hint: string; value: number }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5" title={hint}>
      <dt className="text-xs font-medium text-muted-foreground">
        <span aria-hidden="true">{label}</span>
        <span className="sr-only">{hint}</span>
      </dt>
      <dd className="text-sm font-bold tabular-nums text-primary">{value.toFixed(2)}</dd>
    </div>
  );
}

function MatchTeam({ team }: { team: OddsTeam }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamLogo src={team.logo} name={team.name} className="h-12 w-12 sm:h-14 sm:w-14" />
      <p className="line-clamp-2 min-h-8 text-xs font-semibold leading-4 text-foreground">{team.name}</p>
    </div>
  );
}

function StandingsView({ teams, query }: { teams: Team[]; query: string }) {
  if (!teams.some((team) => team.played > 0)) {
    return <StandingsUnavailable message="Le flux EventsStat ne fournit pas encore de classement renseigné pour la saison actuelle." />;
  }
  const normalizedQuery = normalize(query);
  const filtered = teams.filter((team) => !normalizedQuery || normalize(team.name).includes(normalizedQuery));

  return (
    <div>
      {filtered.length ? (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-muted/45 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="w-16 px-5 py-4 font-semibold">Rang</th>
                  <th className="px-3 py-4 font-semibold">Équipe</th>
                  <th className="px-3 py-4 text-center font-semibold" title="Matchs joués">J</th>
                  <th className="px-3 py-4 text-center font-semibold" title="Victoires">V</th>
                  <th className="px-3 py-4 text-center font-semibold" title="Nuls">N</th>
                  <th className="px-3 py-4 text-center font-semibold" title="Défaites">D</th>
                  <th className="px-3 py-4 text-center font-semibold">Buts</th>
                  <th className="px-3 py-4 text-center font-semibold" title="Différence de buts">+/-</th>
                  <th className="px-5 py-4 text-right font-semibold">Points</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((team) => {
                  const rank = teams.indexOf(team) + 1;
                  const difference = team.goalsFor - team.goalsAgainst;
                  return (
                    <tr key={team.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                      <td className="px-5 py-3.5">
                        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold", rank <= 3 ? "bg-primary/15 text-primary" : "text-muted-foreground")}>
                          {rank}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-3">
                          <TeamLogo src={team.logo} name={team.name} className="h-9 w-9 shrink-0" />
                          <span className="text-sm font-semibold">{team.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-center text-sm text-muted-foreground">{team.played}</td>
                      <td className="px-3 py-3.5 text-center text-sm text-muted-foreground">{team.wins}</td>
                      <td className="px-3 py-3.5 text-center text-sm text-muted-foreground">{team.draws}</td>
                      <td className="px-3 py-3.5 text-center text-sm text-muted-foreground">{team.losses}</td>
                      <td className="px-3 py-3.5 text-center text-xs text-muted-foreground">{team.goalsFor}:{team.goalsAgainst}</td>
                      <td className={cn("px-3 py-3.5 text-center text-xs font-semibold", difference > 0 ? "text-primary" : "text-muted-foreground")}>
                        {difference > 0 ? "+" : ""}{difference}
                      </td>
                      <td className="px-5 py-3.5 text-right text-base font-bold tabular-nums text-primary">{team.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptySearch />
      )}
    </div>
  );
}

function StandingsUnavailable({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center px-5 py-14 text-center">
      <ListOrdered className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      <h2 className="mt-3 font-display text-xl font-semibold">Classement indisponible</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{message}</p>
    </div>
  );
}

function EmptySearch() {
  return (
    <div className="panel flex flex-col items-center px-5 py-14 text-center">
      <Search className="h-7 w-7 text-muted-foreground" />
      <h3 className="mt-3 font-display text-2xl font-semibold">Aucune équipe trouvée</h3>
      <p className="mt-1 text-xs text-muted-foreground">Essayez un autre nom de club.</p>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="page-shell min-h-screen pb-8 pt-3 md:pt-6">
      <div className="h-12 animate-pulse rounded-lg bg-muted" />
      <div className="mt-3 h-11 animate-pulse rounded-xl bg-muted" />
      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {[1, 2, 3].map((item) => <div key={item} className="h-48 animate-pulse rounded-2xl bg-muted" />)}
      </div>
    </div>
  );
}

function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="panel max-w-lg p-8 text-center">
        <h1 className="font-display text-4xl">Une erreur est survenue</h1>
        <p className="mt-3 text-sm text-muted-foreground">{error instanceof Error && error.message ? error.message : "Impossible d’afficher le tournoi."}</p>
        <Button variant="ghost" type="button" onClick={() => void router.invalidate()} className="mt-6 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">
          Réessayer
        </Button>
      </div>
    </main>
  );
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function formatKickoff(isoDate: string) {
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(isoDate));
}
