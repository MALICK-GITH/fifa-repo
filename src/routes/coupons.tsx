import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useHydrated, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Copy, Minus, Plus, Sparkles, Ticket } from "lucide-react";

import { useMatchesWithAllOptions } from "@/hooks/use-all-options";
import { totalOdd } from "@/lib/coupon";
import { COUPON_BOOKMAKERS, toCodeSelections, type CouponBookmaker } from "@/lib/coupon-code";
import { createCouponCode } from "@/lib/coupon-code.functions";
import { tournamentQueryOptions } from "@/lib/football.query";
import { type MatchOption, type OddsMatch } from "@/lib/odds";
import { oddsQueryOptions } from "@/lib/odds.query";
import { AUTO_MIN_ODD, buildAutoCoupon, type CouponPick } from "@/lib/prediction";

const MAX_MATCHES = 10;

export const Route = createFileRoute("/coupons")({
  validateSearch: (): Record<string, never> => ({}),
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData({ ...tournamentQueryOptions, staleTime: 5_000 }),
    context.queryClient.ensureQueryData({ ...oddsQueryOptions, staleTime: 5_000 }),
  ]),
  head: () => ({ meta: [
    { title: "Coupons — Foot Tv" },
    { name: "description", content: "Générez automatiquement un coupon FIFA 3x3 avec les choix proposés et leurs cotes." },
    { property: "og:title", content: "Coupons — Foot Tv" },
    { property: "og:description", content: "Coupons automatiques FIFA 3x3, avec la cote totale." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CouponsPage,
  pendingComponent: () => <main className="page-shell py-8"><p role="status">Chargement des matchs et du classement…</p></main>,
  errorComponent: () => <CouponsError />,
  notFoundComponent: () => <main className="page-shell py-8"><Back /><p className="mt-6">Page introuvable.</p></main>,
});

function Back() {
  return <Link to="/" search={{ vue: "matchs", q: "" }} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" />Retour aux matchs</Link>;
}

function CouponsError() {
  const router = useRouter();
  return <main className="page-shell py-8"><Back /><p className="mt-6">Impossible de charger les données.</p><button type="button" onClick={() => void router.invalidate()} className="mt-4 rounded-xl bg-primary px-5 py-3 text-primary-foreground">Réessayer</button></main>;
}

const formatOdd = (odd: number) => odd.toFixed(2).replace(".", ",");

function CouponsPage() {
  const { data: odds } = useSuspenseQuery(oddsQueryOptions);
  // Same hydration rule as the prediction page: start from the loader's snapshot.
  const { data: standings } = useSuspenseQuery({ ...tournamentQueryOptions, refetchOnMount: false });
  const matches = useMatchesWithAllOptions(odds.ok ? odds.matches : []);
  const tournament = standings.ok ? standings.data : null;

  return (
    <main className="page-shell space-y-4 py-4 md:py-8">
      <Back />
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Ticket className="h-6 w-6 text-primary" aria-hidden="true" />Coupons</h1>
      {!odds.ok ? (
        <p className="panel p-5 text-sm text-muted-foreground">{odds.error}</p>
      ) : (
        <AutoCoupon generate={(count) => buildAutoCoupon(matches, tournament, count)} />
      )}
      <p className="text-xs leading-5 text-muted-foreground">Un coupon combiné n’est gagnant que si toutes ses sélections le sont. Les choix automatiques sont des estimations calculées uniquement à partir du classement, non validées : ni certitude, ni conseil de pari. Cotes : 22bet. Classement : EventsStat.</p>
    </main>
  );
}

function AutoCoupon({ generate }: { generate: (count: number) => CouponPick[] }) {
  const hydrated = useHydrated();
  const [count, setCount] = useState(3);
  // The generated coupon is a snapshot: its odds are those seen when "Générer" was pressed.
  const [coupon, setCoupon] = useState<{ picks: CouponPick[]; requested: number } | null>(null);
  const saveCoupon = useServerFn(createCouponCode);
  // Only Coldbet issues codes for this page.
  const codes: Record<CouponBookmaker, ReturnType<typeof useCodeRequest>> = {
    Coldbet: useCodeRequest(saveCoupon),
  };
  const requestCode = (bookmaker: CouponBookmaker, picks: CouponPick[]) => {
    const code = codes[bookmaker];
    const selections = toCodeSelections(picks);
    // The code must describe the whole coupon: no code rather than a partial one.
    if (!selections.length || selections.length !== picks.length) code.reset();
    else code.mutate({ data: { bookmaker, selections } });
  };
  const generateCoupon = () => {
    const picks = generate(count);
    setCoupon({ picks, requested: count });
    for (const bookmaker of COUPON_BOOKMAKERS) requestCode(bookmaker, picks);
  };

  return (
    <>
      <section className="panel p-5 md:p-7">
        <h2 className="text-lg font-bold">Coupon automatique</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Choisissez le nombre de matchs, puis générez. Chaque choix est calculé uniquement à partir du classement, pour les matchs à venir dont les deux équipes y figurent.</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <span id="count-label" className="text-sm font-semibold">Nombre de matchs</span>
          <div className="flex items-center gap-2" role="group" aria-labelledby="count-label">
            <button type="button" onClick={() => setCount((value) => Math.max(1, value - 1))} disabled={!hydrated || count <= 1} aria-label="Un match de moins" className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted disabled:opacity-40"><Minus className="h-4 w-4" /></button>
            <output aria-live="polite" data-testid="match-count" className="w-10 text-center text-xl font-bold tabular-nums">{count}</output>
            <button type="button" onClick={() => setCount((value) => Math.min(MAX_MATCHES, value + 1))} disabled={!hydrated || count >= MAX_MATCHES} aria-label="Un match de plus" className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted disabled:opacity-40"><Plus className="h-4 w-4" /></button>
          </div>
        </div>
        <button type="button" disabled={!hydrated} onClick={generateCoupon} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
          <Sparkles className="h-4 w-4" aria-hidden="true" />Générer
        </button>
      </section>
      {coupon && (
        <section className="panel p-5 md:p-7" aria-live="polite">
          <h2 className="text-lg font-bold">Votre coupon</h2>
          {coupon.picks.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Aucun match à venir n’est évaluable avec le classement actuel. Aucune sélection fictive n’est ajoutée.</p>
          ) : (
            <>
              {coupon.picks.length < coupon.requested && (
                <p className="mt-3 rounded-xl bg-muted p-3 text-xs leading-5 text-muted-foreground">Seulement {coupon.picks.length} match{coupon.picks.length > 1 ? "s" : ""} sur les {coupon.requested} demandés sont évaluables avec le classement actuel.</p>
              )}
              <ul className="mt-4 space-y-3">
                {coupon.picks.map(({ match, option, probability }) => (
                  <li key={match.id} className="rounded-xl bg-muted p-4">
                    <CouponLine match={match} option={option} />
                    <p className="mt-2 text-xs text-muted-foreground">Estimation d’après le classement : {Math.round(probability * 100)} %.</p>
                  </li>
                ))}
              </ul>
              <CouponTotal odds={coupon.picks.map((pick) => pick.option.odd)} />
              {COUPON_BOOKMAKERS.map((bookmaker) => {
                const code = codes[bookmaker];
                return (
                  <CouponCode
                    key={bookmaker}
                    bookmaker={bookmaker}
                    state={code.isPending ? "pending" : code.data?.ok ? "ready" : code.isIdle ? "idle" : "failed"}
                    code={code.data?.ok ? code.data.code : ""}
                    host={code.data?.ok ? code.data.host : ""}
                    notes={code.data?.ok ? code.data.warnings : code.data?.error ? [code.data.error] : []}
                    onRetry={() => requestCode(bookmaker, coupon.picks)}
                  />
                );
              })}
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Méthode déterministe Poisson–Elo : les buts marqués et encaissés donnent les buts attendus, ajustés par une force Elo estimée avec les victoires et nuls du classement. Sans historique chronologique, ce n’est pas un Elo suivi match par match. Estimations non calibrées. Seuls les choix cotés à partir de {formatOdd(AUTO_MIN_ODD)} sont retenus. Cotes relevées au moment de la génération.</p>
            </>
          )}
        </section>
      )}
    </>
  );
}

function useCodeRequest(saveCoupon: ReturnType<typeof useServerFn<typeof createCouponCode>>) {
  return useMutation({ mutationFn: saveCoupon });
}

function CouponCode({ bookmaker, state, code, host, notes, onRetry }: { bookmaker: CouponBookmaker; state: "idle" | "pending" | "ready" | "failed"; code: string; host: string; notes: string[]; onRetry: () => void }) {
  const [copied, setCopied] = useState("");
  if (state === "idle") return null;
  return (
    <div className="mt-3 rounded-xl border border-border p-4" data-testid={`coupon-code-${bookmaker}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Code du coupon {bookmaker}</p>
      {state === "pending" && <p role="status" className="mt-2 text-sm text-muted-foreground">Création du code…</p>}
      {state === "failed" && (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="min-w-0 text-sm text-muted-foreground">Le code n’a pas pu être créé{notes[0] ? ` : ${notes[0]}` : "."} Aucun code fictif n’est affiché.</p>
          <button type="button" onClick={onRetry} className="min-h-11 shrink-0 rounded-xl bg-muted px-4 text-sm font-semibold">Réessayer</button>
        </div>
      )}
      {state === "ready" && (
        <>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <p data-testid="coupon-code-value" className="min-w-0 truncate font-mono text-2xl font-bold tracking-widest text-primary">{code}</p>
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(code), () => setCopied(""))}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-muted px-4 text-sm font-semibold"
            >
              {copied === code ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              {copied === code ? "Copié" : "Copier"}
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Saisissez ce code sur {host} pour charger ces sélections ; il ne fonctionne que sur ce site. Les cotes y sont celles du bookmaker au moment du chargement.</p>
          {notes.map((note) => <p key={note} className="mt-1 text-xs leading-5 text-muted-foreground">{note}</p>)}
        </>
      )}
    </div>
  );
}

function CouponLine({ match, option }: { match: OddsMatch; option: MatchOption }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{match.home.name} — {match.away.name}</p>
        <p className="mt-0.5 text-sm font-semibold">{option.label}</p>
      </div>
      <p className="text-base font-bold tabular-nums text-primary">{formatOdd(option.odd)}</p>
    </div>
  );
}

function CouponTotal({ odds }: { odds: number[] }) {
  return (
    <p className="mt-4 flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-primary-foreground">
      <span className="text-sm font-semibold">Cote totale · {odds.length} sélection{odds.length > 1 ? "s" : ""}</span>
      <span data-testid="total-odd" className="text-xl font-bold tabular-nums">{formatOdd(totalOdd(odds))}</span>
    </p>
  );
}
