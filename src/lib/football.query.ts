import { queryOptions } from "@tanstack/react-query";

import { getFootballTournament, type FootballResponse } from "./football.functions";

export const tournamentQueryOptions = queryOptions({
  queryKey: ["fifa-tournament", 129],
  queryFn: () => getFootballTournament({ data: { tourney: 129 } }),
  staleTime: 0,
  refetchInterval: 10_000,
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  // A timed-out background refresh must not replace a valid table with an error.
  structuralSharing: (previous, current) => {
    const previousResponse = previous as FootballResponse | undefined;
    const currentResponse = current as FootballResponse;
    return previousResponse?.ok && !currentResponse.ok ? previous : current;
  },
});
