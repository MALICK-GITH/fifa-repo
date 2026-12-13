import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server", () => ({
  setResponseHeader: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: () => ({
      handler: (handler: unknown) => handler,
    }),
  }),
}));

import { getFootballTournament } from "@/lib/football.functions";
import { setResponseHeader } from "@tanstack/react-start/server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Saison du classement", () => {
  it("charge explicitement la saison actuelle 265 sans remplacer une saison vide par 264", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(265)))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        SI: 85,
        N: "FC 25. 3x3. Лига Конференций",
        T: [["Челси", "", "0", "0", "0", "0", "0-0", "0", "chelsea.png"]],
      })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getFootballTournament({ data: { tourney: 129 } });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "https://eventsstat.com/services-api/cyber-fifa/Tournament/GetTournament?sportId=85&tourney=129&iteration=265",
    );
    expect(result).toMatchObject({ ok: true, data: { season: 265, currentSeason: 265, isArchive: false } });
  });

  it("réessaie une fois quand EventsStat dépasse le délai de réponse", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new DOMException("Délai dépassé", "TimeoutError"))
      .mockResolvedValueOnce(new Response(JSON.stringify(265)))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        SI: 85,
        N: "FC 25. 3x3. Лига Конференций",
        T: [["Челси", "", "30", "17", "0", "13", "206-192", "51", "chelsea.png"]],
      })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getFootballTournament({ data: { tourney: 129 } });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({ ok: true, data: { season: 265 } });
  });

  it("lit les points et les positions du fournisseur sans cache intermédiaire", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(265)))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        SI: 85,
        N: "FC 25. 3x3. Лига Конференций",
        T: [
          ["Олимпиакос", "", "", "15", "9", "4", "2", "121-98", "31", "olympiakos.png"],
          ["Рома", "", "", "15", "10", "1", "4", "127-107", "31", "roma.png"],
        ],
      })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getFootballTournament({ data: { tourney: 129 } });

    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    for (const call of fetchMock.mock.calls) {
      expect(call[1]).toMatchObject({
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
    }
    if (!result.ok) throw new Error("Le classement devrait être disponible.");
    expect(result.data.teams.map((team) => [team.name, team.played, team.points])).toEqual([
      ["Olympiakos", 15, 31],
      ["AS Roma", 15, 31],
    ]);
  });
});