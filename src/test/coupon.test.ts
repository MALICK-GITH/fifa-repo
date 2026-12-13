import { describe, expect, it } from "vitest";
import { resolveSelections, toggleSelection, totalOdd } from "@/lib/coupon";
import { parseTournament } from "@/lib/football";
import { parseGameOptions, parseOptions, type OddsMatch } from "@/lib/odds";
import { matchAssistantRequestSchema } from "@/lib/match-assistant";
import { buildAutoCoupon, suggestedOptions } from "@/lib/prediction";

// Roma: 5 scored, 4 conceded per match. Chelsea: 4 scored, 5 conceded.
const tournament = parseTournament({ SI: 85, N: "FC 25. 3x3. Лига Конференций", T: [
  ["Рома", "", "", "10", "6", "0", "4", "50-40", "18", ""],
  ["Челси", "", "", "10", "4", "0", "6", "40-50", "12", ""],
] }, 265, "2026-12-11T14:00:00Z");
const events = [
  { G: 1, T: 1, C: 1.8 }, { G: 1, T: 2, C: 8 }, { G: 1, T: 3, C: 2.5 },
  { G: 8, T: 4, C: 1.45 }, { G: 8, T: 5, C: 1.02 }, { G: 8, T: 6, C: 1.96 },
  { G: 2, T: 7, P: -1.5, C: 2.3 }, { G: 2, T: 8, P: 1.5, C: 1.6 },
  { G: 17, T: 9, P: 8.5, C: 1.9 }, { G: 17, T: 10, P: 8.5, C: 1.9 },
  { G: 15, T: 11, P: 3.5, C: 1.3 }, { G: 15, T: 12, P: 3.5, C: 3 },
  { G: 62, T: 13, P: 4.5, C: 2 }, { G: 62, T: 14, P: 4.5, C: 1.7 },
  { G: 999, T: 4242, C: 3 },
];
const match: OddsMatch = {
  id: "1", league: "FC 25. 3x3. Ligue de conférence", home: { name: "Roma", logo: "" }, away: { name: "Chelsea", logo: "" },
  kickoff: "2026-12-11T15:00:00Z", live: false, period: "", minute: null, score: null,
  odds: { home: 1.8, draw: 8, away: 2.5 }, options: parseOptions(events, "Roma", "Chelsea"),
};
describe("Options d’un match", () => {
  it("lit toutes les familles proposées et ignore les options inconnues", () => {
    expect(match.options.map((option) => option.label)).toEqual([
      "Victoire Roma", "Match nul", "Victoire Chelsea",
      "Roma ou nul", "Roma ou Chelsea", "Nul ou Chelsea",
      "Roma (−1,5)", "Chelsea (+1,5)",
      "Plus de 8,5 buts", "Moins de 8,5 buts",
      "Roma : plus de 3,5 buts", "Roma : moins de 3,5 buts",
      "Chelsea : plus de 4,5 buts", "Chelsea : moins de 4,5 buts",
    ]);
  });

  it("lit toutes les lignes du flux détaillé d’un match, pas seulement la principale", () => {
    const options = parseGameOptions({ Value: { O1: "Roma", O2: "Chelsea", GE: [
      { E: [[{ G: 17, T: 9, P: 7.5, C: 1.4 }, { G: 17, T: 9, P: 8.5, C: 1.9 }], [{ G: 17, T: 10, P: 7.5, C: 2.8 }]] },
      { E: [[{ G: 136, T: 731, P: 6.004, C: 67 }]] },
    ] } });
    expect(options.map((option) => option.label)).toEqual(["Plus de 7,5 buts", "Plus de 8,5 buts", "Moins de 7,5 buts"]);
    expect(parseGameOptions({ Value: {} })).toEqual([]);
  });

  it("transmet à l’assistant les autres options que 1/N/2", () => {
    const parsed = matchAssistantRequestSchema.parse({ question: "Que veut dire le handicap ?", match: {
      id: "1", league: "FC 25. 3x3", home: "Roma", away: "Chelsea", live: true, score: { home: 1, away: 0 }, minute: 1, period: "",
      odds: { home: 1.8, draw: 8, away: 2.5 }, options: [{ label: "Chelsea (+1,5)", odd: 1.6 }],
    } });
    expect(parsed.match.options).toEqual([{ label: "Chelsea (+1,5)", odd: 1.6 }]);
  });

});

describe("Coupons", () => {
  it("génère en mode auto le choix le plus probable de chaque match évaluable, dans la limite demandée", () => {
    const second = { ...match, id: "2" };
    const live = { ...match, id: "3", live: true };
    const coupon = buildAutoCoupon([match, second, live], tournament, 5);
    expect(coupon.map((pick) => pick.match.id)).toEqual(["1", "2"]);
    expect(coupon[0]?.option.id).toBe(suggestedOptions(match, tournament)[0]?.option.id);
    expect(buildAutoCoupon([match, second], tournament, 1)).toHaveLength(1);
  });

  it("ne crée aucun coupon sans le tableau du classement", () => {
    expect(buildAutoCoupon([match], null, 3)).toEqual([]);
    expect(buildAutoCoupon([{ ...match, home: { name: "Inconnue", logo: "" } }], tournament, 3)).toEqual([]);
  });

  it("écarte les cotes inférieures à 1,20", () => {
    const top = suggestedOptions(match, tournament)[0]!;
    const options = match.options.map((option) => (option.id === top.option.id ? { ...option, odd: 1.1 } : option));
    expect(suggestedOptions({ ...match, options }, tournament).some((pick) => pick.option.id === top.option.id)).toBe(false);
  });

  it("propose un seul meilleur choix par match pour les prédictions et les coupons", () => {
    const suggestions = suggestedOptions(match, tournament);
    expect(suggestions).toHaveLength(1);
    expect(buildAutoCoupon([match], tournament, 3)).toEqual(suggestions);
  });

  it("ne duplique pas un match et respecte un nombre nul", () => {
    expect(buildAutoCoupon([{ ...match, options: [] }], tournament, 3)).toEqual([]);
    expect(buildAutoCoupon([match, match], tournament, 3)).toHaveLength(1);
    expect(buildAutoCoupon([match], tournament, 0)).toEqual([]);
  });

  it("garde une seule option par match en mode manuel", () => {
    let selections = toggleSelection({}, "1", "1-1-");
    selections = toggleSelection(selections, "1", "17-9-8.5");
    selections = toggleSelection(selections, "2", "1-3-");
    expect(selections).toEqual({ "1": "17-9-8.5", "2": "1-3-" });
    expect(toggleSelection(selections, "2", "1-3-")).toEqual({ "1": "17-9-8.5" });
  });

  it("multiplie les cotes et retire les options qui ne sont plus proposées", () => {
    expect(totalOdd([1.8, 2, 1.5])).toBeCloseTo(5.4);
    const resolved = resolveSelections({ "1": "17-9-8.5", "9": "1-1-" }, [match]);
    expect(resolved.map((item) => item.option.odd)).toEqual([1.9]);
  });
});
