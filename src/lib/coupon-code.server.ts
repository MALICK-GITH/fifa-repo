import {
  COLDBET, STORED_PRICE_WARNING, coldbetFeedUrl, couponEvents, couponPayload, isAcceptedMarket, priceEvents,
  readCouponBody, readCouponCode, savedCouponMatches, type CouponCodeSelection, type CouponEvent, type FeedGame,
} from "./coupon-code";

type Fetch = typeof fetch;
type Answer = { Success?: unknown; Error?: unknown; Value?: unknown };

export interface CreateCodeResult {
  success: boolean;
  code: string;
  host: string;
  verified: boolean;
  priceSource: "live" | "stored";
  warnings: string[];
  error: string;
}

export interface VerifyCodeResult {
  valid: boolean;
  verified: boolean;
  found: number;
  expected: number;
  reason: string;
}

const SERVICE = `${COLDBET.baseUrl}/service-api/LiveBet/Open`;
const PRICE_CHANGED = /price.{0,10}chang|cote|coefficient/i;
const GATEWAY_ERROR = "Erreur de passerelle : Coldbet n’a pas répondu correctement.";

/** Throws on a timeout, a network failure, a status other than 200 or an unreadable body. */
async function call(fetchImpl: Fetch, url: string, body?: unknown): Promise<Answer> {
  const response = await fetchImpl(url, {
    method: body ? "POST" : "GET",
    headers: COLDBET.headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "manual",
    signal: AbortSignal.timeout(COLDBET.timeout),
  });
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  const answer: unknown = await response.json();
  if (!answer || typeof answer !== "object") throw new Error("Réponse illisible");
  return answer as Answer;
}

const bookmakerError = (answer: Answer, fallback: string) =>
  (typeof answer.Error === "string" && answer.Error.trim() ? answer.Error.trim().slice(0, 200) : fallback);

/**
 * Reads a code back at Coldbet. A timeout or an unreadable answer is `verified: false`, never `valid: true`.
 * With `sent`, the selections read back must also be the ones that were saved.
 */
export async function verifyCode(code: string, expected: number, fetchImpl: Fetch = fetch, sent?: CouponEvent[]): Promise<VerifyCodeResult> {
  const base = { valid: false, verified: false, found: 0, expected };
  let answer: Answer;
  try {
    answer = await call(fetchImpl, `${SERVICE}/GetCoupon`, readCouponBody(code));
  } catch {
    return { ...base, reason: "Vérification impossible : Coldbet n’a pas répondu correctement." };
  }
  if (answer.Success !== true) return { ...base, verified: true, reason: bookmakerError(answer, "Code refusé par Coldbet.") };
  const events = (answer.Value as { Events?: unknown } | null | undefined)?.Events;
  if (!Array.isArray(events)) return { ...base, reason: "Vérification impossible : réponse de Coldbet illisible." };
  const found = events.length;
  if (found < expected) return { ...base, verified: true, found, reason: `Matchs expirés (${found}/${expected})` };
  if (sent && !savedCouponMatches(sent, events)) return { ...base, verified: true, found, reason: "Le coupon relu ne correspond pas aux sélections." };
  return { valid: true, verified: true, found, expected, reason: "" };
}

/**
 * Saves the selections at Coldbet and returns the code only once Coldbet reads it back intact.
 *
 * Example with two selections (home win, then under 8.5 goals):
 *   await createCode([
 *     { matchId: "779047625", type: 1, line: null, odd: 2.15, live: false },
 *     { matchId: "779054270", type: 10, line: 8.5, odd: 1.9, live: false },
 *   ]);
 *   // -> { success: true, code: "J7BM6", host: "coldbet1f.com", verified: true, priceSource: "live", warnings: [], error: "" }
 */
export async function createCode(legs: CouponCodeSelection[], fetchImpl: Fetch = fetch): Promise<CreateCodeResult> {
  const result: CreateCodeResult = { success: false, code: "", host: COLDBET.host, verified: false, priceSource: "stored", warnings: [], error: "" };
  if (!legs.length) return { ...result, error: "Aucune sélection à enregistrer." };
  // Content errors are refused before any network call.
  const refused = legs.find((leg) => !isAcceptedMarket(leg.type));
  if (refused) return { ...result, error: `Marché non pris en charge pour un code Coldbet (type ${refused.type}).` };

  const stored = couponEvents(legs);
  // A feed that fails or does not list an option falls back to the stored odd.
  const loadPrices = async () => {
    const feed = await call(fetchImpl, coldbetFeedUrl()).then((answer) => (Array.isArray(answer.Value) ? (answer.Value as FeedGame[]) : undefined), () => undefined);
    return priceEvents(stored, feed);
  };
  try {
    let priced = await loadPrices();
    let saved = await call(fetchImpl, `${SERVICE}/SaveCoupon`, couponPayload(priced.events));
    // Moving odds: reload them and retry once, never in a loop.
    if (saved.Success !== true && PRICE_CHANGED.test(bookmakerError(saved, ""))) {
      priced = await loadPrices();
      saved = await call(fetchImpl, `${SERVICE}/SaveCoupon`, couponPayload(priced.events));
    }
    const priceSource = priced.source;
    const warnings = priceSource === "stored" ? [STORED_PRICE_WARNING] : [];
    if (saved.Success !== true) return { ...result, priceSource, warnings, error: bookmakerError(saved, "Coupon refusé par Coldbet.") };
    const code = readCouponCode(saved.Value);
    if (!code) return { ...result, priceSource, warnings, error: "Le bookmaker n’a renvoyé aucun code" };
    const check = await verifyCode(code, stored.length, fetchImpl, priced.events);
    // An unverified code is never handed out as valid.
    if (!check.valid) return { ...result, verified: check.verified, priceSource, warnings, error: check.reason };
    return { success: true, code, host: COLDBET.host, verified: true, priceSource, warnings, error: "" };
  } catch (error) {
    // Only the cause is logged, never the bookmaker's full answer.
    console.error("Code Coldbet : erreur de passerelle", error instanceof Error ? error.message : "inconnue");
    return { ...result, error: GATEWAY_ERROR };
  }
}
