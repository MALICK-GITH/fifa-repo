import { useQueries } from "@tanstack/react-query";

import type { OddsMatch } from "@/lib/odds";
import { matchOptionsQueryOptions } from "@/lib/odds.query";

/** Replaces each match's main lines with its full option list once that list has loaded. */
export function useMatchesWithAllOptions(matches: OddsMatch[]): OddsMatch[] {
  const details = useQueries({ queries: matches.map((match) => matchOptionsQueryOptions(match.id)) });
  return matches.map((match, index) => {
    const detail = details[index]?.data;
    return detail?.ok ? { ...match, options: detail.options } : match;
  });
}
