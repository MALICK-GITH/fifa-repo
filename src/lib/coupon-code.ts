import type { MatchOption, OddsMatch } from "./odds";

/** Single place for everything that identifies Coldbet; the partner is never a user input. */
export const COLDBET = {
  host: "coldbet1f.com",
  baseUrl: "https://coldbet1f.com",
  /** Codes are scoped to this partner: one saved or read with another partner is "Code incorrect". */
  partner: 421,
  timeout: 7_000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Accept-Language": "fr",
  },
} as const;

/** Bookmakers whose "save coupon" service issues the codes shown on the Coupons page. */
export const COUPON_BOOKMAKERS = ["Coldbet"] as const;
export type CouponBookmaker = (typeof COUPON_BOOKMAKERS)[number];
export const MAX_CODE_SELECTIONS = 10;
export const STORED_PRICE_WARNING = "Cote du moment de la sélection, le bookmaker peut l’avoir ajustée.";

/** 1X2, double chance, handicap, totals, team totals, both teams to score, odd/even, exact score. */
const ACCEPTED_TYPES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 180, 181, 182, 183, 731]);
export const isAcceptedMarket = (type: number) => ACCEPTED_TYPES.has(type);

/** Coldbet's feed has no group: never add `gr=`. */
export function coldbetFeedUrl() {
  const query = new URLSearchParams({
    sports: "85", count: "50", lng: "fr", mode: "4", country: "96", partner: String(COLDBET.partner),
    getEmpty: "true", virtualSports: "true", noFilterBlockEvent: "true",
  });
  return `${COLDBET.baseUrl}/service-api/LiveFeed/Get1x2_VZip?${query}`;
}

/** What the bookmaker needs to identify one selection: its game, outcome type and line. */
export interface CouponCodeSelection {
  matchId: string;
  type: number;
  line: number | null;
  /** Odd seen when the selection was made; used when Coldbet's feed does not list the option. */
  odd: number;
  live: boolean;
  /** FIFA matches are virtual (the default); only real football before kick-off is filed differently. */
  virtual?: boolean;
}

export interface CouponEvent {
  GameId: number;
  Kind: 1 | 3;
  Type: number;
  Coef: number;
  Price: number;
  Param: number;
  PlayerId: 0;
  Seconds: 0;
}

/** Virtual (FIFA) and live games are kind 1; real football before kick-off is kind 3. */
export const legKind = (virtual: boolean, live: boolean): 1 | 3 => (virtual || live ? 1 : 3);

/** Option ids are `${group}-${type}-${line}` (see parseOptions): the type is the feed's own outcome id. */
export function optionType(option: MatchOption) {
  const type = Number(option.id.split("-")[1]);
  return Number.isInteger(type) && type > 0 ? type : null;
}

/** Selections the bookmaker can identify; a pick without a readable outcome type is left out, never guessed. */
export function toCodeSelections(picks: { match: OddsMatch; option: MatchOption }[]): CouponCodeSelection[] {
  const selections: CouponCodeSelection[] = [];
  for (const { match, option } of picks) {
    const type = optionType(option);
    if (type === null || !/^\d{1,15}$/.test(match.id)) continue;
    selections.push({ matchId: match.id, type, line: option.line, odd: option.odd, live: match.live });
  }
  return selections;
}

export function couponEvents(selections: CouponCodeSelection[]): CouponEvent[] {
  return selections.map((selection) => ({
    GameId: Number(selection.matchId),
    Kind: legKind(selection.virtual ?? true, selection.live),
    Type: selection.type,
    Coef: selection.odd,
    Price: selection.odd,
    Param: selection.line ?? 0,
    PlayerId: 0,
    Seconds: 0,
  }));
}

export interface FeedGame {
  I?: number;
  E?: { T?: number; C?: number; P?: number }[];
}

/** Uses Coldbet's current odd where its feed lists the option, the stored odd otherwise. */
export function priceEvents(events: CouponEvent[], feed: FeedGame[] | undefined) {
  let source: "live" | "stored" = "live";
  const priced = events.map((event) => {
    const price = feed?.find((game) => game.I === event.GameId)?.E
      ?.find((item) => item.T === event.Type && (item.P ?? 0) === event.Param)?.C;
    if (typeof price === "number" && price > 1) return { ...event, Coef: price, Price: price };
    source = "stored";
    return event;
  });
  return { events: priced, source: source as "live" | "stored" };
}

/** Body of the bookmaker's "save coupon" call. Coldbet refuses a combined type on a single selection. */
export function couponPayload(events: CouponEvent[]) {
  return {
    Events: events,
    Summ: "0",
    Lng: "fr",
    Vid: 0,
    Source: 0,
    Type: events.length > 1 ? 2 : 1,
    CfView: 0,
    notWait: false,
    partner: COLDBET.partner,
  };
}

export const readCouponBody = (code: string) => ({ Guid: code, Lng: "fr", partner: COLDBET.partner });

/** The code is the value itself, or the Guid / Code / Coupon field of an object. */
export function readCouponCode(value: unknown) {
  const fields = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const raw = fields ? (fields["Guid"] ?? fields["Code"] ?? fields["Coupon"]) : value;
  const code = typeof raw === "string" ? raw.trim() : "";
  return /^[A-Z0-9]{4,12}$/i.test(code) ? code : "";
}

/** A code is shown only when the bookmaker reads back exactly the selections that were sent. */
export function savedCouponMatches(
  sent: CouponEvent[],
  saved: { GameId?: number; Type?: number; Param?: number }[] | undefined,
) {
  if (!saved || saved.length !== sent.length) return false;
  return sent.every((event) =>
    saved.some((item) => item.GameId === event.GameId && item.Type === event.Type && (item.Param ?? 0) === event.Param));
}
