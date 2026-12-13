import type { MatchOption, OddsMatch } from "./odds";

/** Manual coupon: match id -> chosen option id. One option per match. */
export type CouponSelections = Record<string, string>;

/** Choosing an option replaces the match's previous one; choosing it again removes it. */
export function toggleSelection(selections: CouponSelections, matchId: string, optionId: string): CouponSelections {
  const { [matchId]: current, ...rest } = selections;
  return current === optionId ? rest : { ...rest, [matchId]: optionId };
}

/** Keeps only selections whose match and option are still offered, with their current odds. */
export function resolveSelections(selections: CouponSelections, matches: OddsMatch[]) {
  const resolved: { match: OddsMatch; option: MatchOption }[] = [];
  for (const match of matches) {
    const option = match.options.find((item) => item.id === selections[match.id]);
    if (option) resolved.push({ match, option });
  }
  return resolved;
}

/** A combined coupon pays the product of its odds. */
export function totalOdd(odds: number[]) {
  return odds.reduce((product, odd) => product * odd, 1);
}
