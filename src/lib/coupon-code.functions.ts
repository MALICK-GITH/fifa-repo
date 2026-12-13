import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { COUPON_BOOKMAKERS, MAX_CODE_SELECTIONS } from "./coupon-code";
import { createCode } from "./coupon-code.server";

export type CouponCodeResponse = { ok: true; code: string; host: string; warnings: string[] } | { ok: false; error: string };

const inputSchema = z.object({
  bookmaker: z.enum(COUPON_BOOKMAKERS),
  selections: z.array(z.object({
    matchId: z.string().regex(/^\d{1,15}$/),
    type: z.number().int().min(1).max(100_000),
    line: z.number().min(-1000).max(1000).nullable(),
    odd: z.number().gt(1).max(100_000),
    live: z.boolean(),
  })).min(1).max(MAX_CODE_SELECTIONS),
});

/** Saves the coupon at Coldbet and returns its code, only once Coldbet reads it back intact. */
export const createCouponCode = createServerFn({ method: "POST" })
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<CouponCodeResponse> => {
    const result = await createCode(data.selections);
    return result.success && result.verified
      ? { ok: true, code: result.code, host: result.host, warnings: result.warnings }
      : { ok: false, error: result.error };
  });
