import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import type { FootballResponse } from "@/lib/football.functions";
import { tournamentQueryOptions } from "@/lib/football.query";

describe("Synchronisation du classement", () => {
  it("vérifie le fournisseur toutes les dix secondes sans période de fraîcheur", () => {
    expect(tournamentQueryOptions.refetchInterval).toBe(10_000);
    expect(tournamentQueryOptions.staleTime).toBe(0);
  });

  it("relit le classement à chaque retour dans l'application ou reconnexion", () => {
    expect(tournamentQueryOptions.refetchOnMount).toBe("always");
    expect(tournamentQueryOptions.refetchOnWindowFocus).toBe("always");
    expect(tournamentQueryOptions.refetchOnReconnect).toBe("always");
  });

  it("conserve le dernier classement valide si une actualisation échoue", async () => {
    const queryClient = new QueryClient();
    const previous = {
      ok: true,
      data: { teams: [{ name: "Chelsea", points: 51 }] },
    } as unknown as FootballResponse;
    const failed: FootballResponse = { ok: false, error: "Indisponible" };
    queryClient.setQueryData(tournamentQueryOptions.queryKey, previous);

    await queryClient.fetchQuery({
      ...tournamentQueryOptions,
      queryFn: async () => failed,
    });

    expect(queryClient.getQueryData(tournamentQueryOptions.queryKey)).toBe(previous);
  });
});