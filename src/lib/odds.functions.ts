import { createServerFn } from "@tanstack/react-start";

import { z } from "zod";

import {
  parseGameOptions,
  parseOddsFeed,
  type MatchOption,
  type OddsMatch,
  type RawGameDetail,
  type RawOddsFeed,
} from "./odds";

export type OddsResponse = { ok: true; matches: OddsMatch[] } | { ok: false; error: string };

const FEED_URL =
  "https://22bet.com/LiveFeed/Get1x2_VZip?sports=85&count=100&lng=fr&mode=4&cyberFlag=1";

export const getFifaOdds = createServerFn({ method: "GET" }).handler(
  async (): Promise<OddsResponse> => {
    try {
      const response = await fetch(FEED_URL, {
        headers: { Accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`22bet a répondu ${response.status}.`);
      const raw = (await response.json()) as RawOddsFeed;
      if (raw.Success === false || !Array.isArray(raw.Value)) throw new Error("Flux de cotes invalide.");
      return { ok: true, matches: parseOddsFeed(raw) };
    } catch (error) {
      console.error("Impossible de charger les cotes FIFA", error);
      return { ok: false, error: "Les cotes sont momentanément indisponibles." };
    }
  },
);

export type MatchOptionsResponse = { ok: true; options: MatchOption[] } | { ok: false };

/** Every line the bookmaker offers for one match; callers fall back to the list's main lines. */
export const getMatchOptions = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ id: z.string().regex(/^\d{1,15}$/) }).parse(data))
  .handler(async ({ data }): Promise<MatchOptionsResponse> => {
    try {
      const response = await fetch(
        `https://22bet.com/LiveFeed/GetGameZip?id=${data.id}&lng=fr&cfview=0&isSubGames=false&GroupEvents=true`,
        { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(15_000) },
      );
      if (!response.ok) throw new Error(`22bet a répondu ${response.status}.`);
      const options = parseGameOptions((await response.json()) as RawGameDetail);
      if (!options.length) throw new Error("Aucune option lisible.");
      return { ok: true, options };
    } catch (error) {
      console.error("Impossible de charger les options du match", error);
      return { ok: false };
    }
  });
