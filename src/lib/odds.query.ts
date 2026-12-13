import { queryOptions } from "@tanstack/react-query";
import { getFifaOdds, getMatchOptions } from "./odds.functions";

// Shared by the match list and detail page; preserve the hydration snapshot.
export const oddsQueryOptions = queryOptions({
  queryKey: ["fifa-odds"],
  queryFn: () => getFifaOdds(),
  staleTime: 0,
  refetchOnMount: false,
  refetchInterval: 10_000,
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
});

// One match's full option list; a failed read keeps the list feed's main lines.
export const matchOptionsQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["fifa-match-options", id],
    queryFn: () => getMatchOptions({ data: { id } }),
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
