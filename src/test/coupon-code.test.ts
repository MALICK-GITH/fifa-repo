import { describe, expect, it, vi } from "vitest";
import { coldbetFeedUrl, couponEvents, couponPayload, readCouponBody, savedCouponMatches, STORED_PRICE_WARNING, toCodeSelections, type CouponCodeSelection } from "@/lib/coupon-code";
import { createCode, verifyCode } from "@/lib/coupon-code.server";
import { parseOptions, type OddsMatch } from "@/lib/odds";

const options = parseOptions([
  { G: 1, T: 1, C: 1.8 }, { G: 1, T: 2, C: 8 }, { G: 1, T: 3, C: 2.5 },
  { G: 2, T: 7, P: -1.5, C: 2.3 }, { G: 17, T: 10, P: 8.5, C: 1.9 },
], "Roma", "Chelsea");
const match = (id: string, live: boolean): OddsMatch => ({
  id, league: "FC 25. 3x3", home: { name: "Roma", logo: "" }, away: { name: "Chelsea", logo: "" },
  kickoff: "2026-12-11T15:00:00Z", live, period: "", minute: null, score: null,
  odds: { home: 1.8, draw: 8, away: 2.5 }, options,
});
const option = (id: string) => options.find((item) => item.id === id)!;

const legs: CouponCodeSelection[] = [
  { matchId: "10", type: 10, line: 8.5, odd: 1.9, live: false },
  { matchId: "11", type: 1, line: null, odd: 1.8, live: false },
];
const readBack = [{ GameId: 10, Type: 10, Param: 8.5 }, { GameId: 11, Type: 1, Param: 0 }];
type Reply = { status?: number; body?: unknown } | Error;
/** Simulated HTTP: no real network call. Answers are picked by the path of the request. */
function http(replies: { feed?: Reply; save?: Reply[]; read?: Reply }) {
  const saves = [...(replies.save ?? [])];
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    const reply = url.includes("Get1x2_VZip") ? replies.feed ?? { body: { Success: true, Value: [] } }
      : url.endsWith("SaveCoupon") ? saves.shift()!
        : replies.read!;
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  });
}
const bodies = (fetchMock: ReturnType<typeof http>, path: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path)).map(([, init]) => JSON.parse(String(init?.body)));

describe("code de coupon du bookmaker", () => {
  it("envoie le match, l’option, la ligne et la cote de chaque sélection", () => {
    const events = couponEvents(toCodeSelections([
      { match: match("778703053", false), option: option("2-7--1.5") },
      { match: match("778697502", true), option: option("1-3-") },
    ]));
    expect(events).toMatchObject([
      { GameId: 778703053, Type: 7, Param: -1.5, Coef: 2.3, Price: 2.3, Kind: 1 },
      { GameId: 778697502, Type: 3, Param: 0, Coef: 2.5, Price: 2.5, Kind: 1 },
    ]);
  });

  it("classe le FIFA et le direct en 1, le football réel avant le coup d’envoi en 3", () => {
    const kinds = couponEvents([
      { ...legs[0]!, live: false },
      { ...legs[0]!, virtual: false, live: false },
      { ...legs[0]!, virtual: false, live: true },
    ]).map((event) => event.Kind);
    expect(kinds).toEqual([1, 3, 1]);
  });

  it("écarte une sélection que le bookmaker ne peut pas identifier", () => {
    const unknown = { ...option("1-1-"), id: "inconnu" };
    expect(toCodeSelections([{ match: match("1", false), option: unknown }])).toEqual([]);
  });

  it("n’accepte un code que si le bookmaker relit exactement les mêmes sélections", () => {
    const events = couponEvents(legs);
    expect(savedCouponMatches(events, readBack)).toBe(true);
    expect(savedCouponMatches(events, readBack.slice(0, 1))).toBe(false);
    expect(savedCouponMatches(events, [readBack[1]!, { GameId: 10, Type: 9, Param: 8.5 }])).toBe(false);
    expect(savedCouponMatches(events, undefined)).toBe(false);
  });

  it("interroge le flux Coldbet avec le partenaire 421 et sans groupe", () => {
    const url = new URL(coldbetFeedUrl());
    expect(url.origin + url.pathname).toBe("https://coldbet1f.com/service-api/LiveFeed/Get1x2_VZip");
    expect(url.searchParams.get("partner")).toBe("421");
    expect(url.searchParams.has("gr")).toBe(false);
  });

  it("envoie à Coldbet un pari simple pour un match, un combiné à partir de deux, toujours avec le partenaire 421", () => {
    const events = couponEvents(legs);
    expect(couponPayload(events.slice(0, 1))).toMatchObject({ Type: 1, Summ: "0", partner: 421 });
    expect(couponPayload(events)).toMatchObject({ Type: 2, partner: 421 });
    expect(readCouponBody("J7BM6")).toEqual({ Guid: "J7BM6", Lng: "fr", partner: 421 });
  });
});

describe("création et relecture d’un code Coldbet (HTTP simulé)", () => {
  it("crée le code avec les cotes du flux et le relit avec le partenaire 421", async () => {
    const fetchMock = http({
      feed: { body: { Success: true, Value: [{ I: 10, E: [{ T: 10, P: 8.5, C: 1.95 }] }, { I: 11, E: [{ T: 1, C: 1.75 }] }] } },
      save: [{ body: { Success: true, Value: "J7BM6" } }],
      read: { body: { Success: true, Value: { Events: readBack } } },
    });
    expect(await createCode(legs, fetchMock)).toEqual({ success: true, code: "J7BM6", host: "coldbet1f.com", verified: true, priceSource: "live", warnings: [], error: "" });
    const [saved] = bodies(fetchMock, "SaveCoupon");
    expect(saved).toMatchObject({ partner: 421, Type: 2, Events: [{ GameId: 10, Kind: 1, Coef: 1.95, Price: 1.95 }, { GameId: 11, Kind: 1, Coef: 1.75 }] });
    expect(bodies(fetchMock, "GetCoupon")).toEqual([{ Guid: "J7BM6", Lng: "fr", partner: 421 }]);
  });

  it("reprend la cote de la sélection quand le flux ne la donne pas, et le signale", async () => {
    const fetchMock = http({ feed: new Error("timeout"), save: [{ body: { Success: true, Value: { Guid: "ABCD1" } } }], read: { body: { Success: true, Value: { Events: readBack } } } });
    const result = await createCode(legs, fetchMock);
    expect(result).toMatchObject({ success: true, code: "ABCD1", priceSource: "stored", warnings: [STORED_PRICE_WARNING] });
    expect(bodies(fetchMock, "SaveCoupon")[0].Events[0]).toMatchObject({ Coef: 1.9, Price: 1.9 });
  });

  it("remonte le refus du bookmaker sans code", async () => {
    const result = await createCode(legs, http({ save: [{ body: { Success: false, Error: "Événement bloqué" } }] }));
    expect(result).toMatchObject({ success: false, code: "", error: "Événement bloqué" });
  });

  it("réessaie une seule fois quand la cote a changé", async () => {
    const changed = { body: { Success: false, Error: "Price changed" } };
    const fetchMock = http({ save: [changed, changed, { body: { Success: true, Value: "NEVER1" } }] });
    expect(await createCode(legs, fetchMock)).toMatchObject({ success: false, code: "", error: "Price changed" });
    expect(bodies(fetchMock, "SaveCoupon")).toHaveLength(2);
  });

  it("refuse un marché non pris en charge avant tout appel réseau", async () => {
    const fetchMock = http({});
    expect(await createCode([{ ...legs[0]!, type: 999 }], fetchMock)).toMatchObject({ success: false, code: "" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ne donne aucun code sur une erreur de passerelle ou sans code renvoyé", async () => {
    expect(await createCode(legs, http({ save: [{ status: 502 }] }))).toMatchObject({ success: false, code: "" });
    expect(await createCode(legs, http({ save: [{ body: { Success: true, Value: "" } }] }))).toMatchObject({ success: false, code: "", error: "Le bookmaker n’a renvoyé aucun code" });
  });

  it("déclare invalide un code relu avec moins de matchs qu’attendu", async () => {
    const read = { body: { Success: true, Value: { Events: readBack.slice(0, 1) } } };
    expect(await verifyCode("J7BM6", 2, http({ read }))).toEqual({ valid: false, verified: true, found: 1, expected: 2, reason: "Matchs expirés (1/2)" });
    expect(await createCode(legs, http({ save: [{ body: { Success: true, Value: "J7BM6" } }], read }))).toMatchObject({ success: false, code: "" });
  });

  it("ne tient jamais une vérification en échec pour une preuve de validité", async () => {
    for (const read of [new Error("timeout"), { status: 500 }, { body: { Success: true, Value: null } }]) {
      expect(await verifyCode("J7BM6", 2, http({ read }))).toMatchObject({ valid: false, verified: false });
    }
    const result = await createCode(legs, http({ save: [{ body: { Success: true, Value: "J7BM6" } }], read: new Error("timeout") }));
    expect(result).toMatchObject({ success: false, code: "", verified: false });
  });
});
