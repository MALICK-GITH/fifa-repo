import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useMatchesWithAllOptions } from "@/hooks/use-all-options";
import { tournamentQueryOptions } from "@/lib/football.query";
import { oddsQueryOptions } from "@/lib/odds.query";
import { suggestedOptions } from "@/lib/prediction";

export const Route = createFileRoute("/prediction/$matchId")({
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData({ ...tournamentQueryOptions, staleTime: 5_000 }),
    context.queryClient.ensureQueryData({ ...oddsQueryOptions, staleTime: 5_000 }),
  ]),
  head: () => ({ meta: [
    { title: "Meilleurs choix proposés — Foot Tv" },
    { name: "description", content: "Choix proposés pour les matchs FIFA 3x3 avec leurs cotes." },
    { property: "og:title", content: "Meilleurs choix proposés — Foot Tv" },
    { property: "og:description", content: "Consultez les choix proposés et leurs cotes pour chaque match FIFA 3x3." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PredictionPage,
  pendingComponent: () => <main className="page-shell py-8"><p role="status">Chargement du match et du classement…</p></main>,
  errorComponent: () => <PredictionError />,
  notFoundComponent: () => <main className="page-shell py-8"><Back /><p className="mt-6">Match introuvable.</p></main>,
});

function Back() {
  return <Link to="/" search={{ vue: "matchs", q: "" }} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" />Retour aux matchs</Link>;
}

function PredictionError() {
  const router = useRouter();
  return <main className="page-shell py-8"><Back /><p className="mt-6">Impossible de charger les données.</p><button type="button" onClick={() => void router.invalidate()} className="mt-4 rounded-xl bg-primary px-5 py-3 text-primary-foreground">Réessayer</button></main>;
}

function PredictionPage() {
  const { matchId } = Route.useParams();
  const { data: odds } = useSuspenseQuery(oddsQueryOptions);
  // The loader supplies the initial snapshot. Polling resumes after hydration;
  // an immediate mount refresh can change its timestamp during the first render.
  const { data: standings } = useSuspenseQuery({ ...tournamentQueryOptions, refetchOnMount: false });
  const listed = odds.ok ? odds.matches.find((item) => item.id === matchId) : undefined;
  const [match] = useMatchesWithAllOptions(listed ? [listed] : []);
  if (!match) return <main className="page-shell py-6"><Back /><h1 className="mt-6 text-xl font-semibold">Match indisponible</h1><p className="mt-2 text-sm text-muted-foreground">{odds.ok ? "Ce match n’est plus dans le flux actuel. Aucun résultat ni pronostic n’est inventé." : odds.error}</p></main>;
  const tournament = standings.ok ? standings.data : null;
  const suggestions = suggestedOptions(match, tournament);
  const comma = (value: number, digits: number) => value.toFixed(digits).replace(".", ",");
  return (
    <main className="page-shell space-y-4 py-4 md:py-8">
      <Back />
      <h1 className="text-xl font-bold">{match.home.name} — {match.away.name}</h1>
      <section className="panel p-5 md:p-7">
        <h2 className="text-lg font-bold">Meilleurs choix proposés</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">{suggestions.map(({ option }) => (
          <li key={option.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-primary/10 p-4 ring-1 ring-primary/30">
            <span className="min-w-0 text-sm font-semibold">{option.label}</span>
            <span className="font-bold tabular-nums text-primary">{comma(option.odd, 2)}</span>
          </li>
        ))}</ul>
        {!suggestions.length && <p className="mt-3 text-sm text-muted-foreground">Le classement ne permet d’évaluer aucun choix pour ce match.</p>}
        <Link to="/coupons" className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">Créer un coupon</Link>
      </section>
    </main>
  );
}