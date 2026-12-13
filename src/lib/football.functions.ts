import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { parseTournament, type RawTournament, type TournamentData } from "./football";

export type FootballResponse =
  | { ok: true; data: TournamentData }
  | { ok: false; error: string };

const API_ROOT = "https://eventsstat.com/services-api/cyber-fifa/Tournament";

class ProviderResponseError extends Error {
  constructor(readonly status: number) {
    super(`EventsStat a répondu ${status}.`);
  }
}

async function fetchJson(url: string) {
  let lastError: unknown;

  // EventsStat occasionally exceeds its response time. Retry once while keeping
  // the total wait close to the previous single fifteen-second attempt.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "Cache-Control": "no-cache" },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new ProviderResponseError(response.status);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (
        error instanceof ProviderResponseError &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429
      ) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("EventsStat est injoignable.");
}

export const getFootballTournament = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ tourney: z.number().int().min(1).max(999) }).parse(data))
  .handler(async ({ data }): Promise<FootballResponse> => {
    setResponseHeader("Cache-Control", "no-store");
    try {
      const query = `sportId=85&tourney=${data.tourney}`;
      const rawIteration = await fetchJson(`${API_ROOT}/GetIteration?${query}`);
      const season = Number(rawIteration);
      if (!Number.isInteger(season) || season < 1) throw new Error("Saison du tournoi invalide.");
      const rawTournament = await fetchJson(
        `${API_ROOT}/GetTournament?${query}&iteration=${season}`,
      );

      const tournament = parseTournament(
        rawTournament as RawTournament,
        season,
        new Date().toISOString(),
      );

      return { ok: true, data: tournament };
    } catch (error) {
      console.error("Impossible de charger le tournoi FIFA", error);
      return {
        ok: false,
        error: "Les données du tournoi sont momentanément indisponibles.",
      };
    }
  });
