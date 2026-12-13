import { z } from "zod";

export const matchAssistantRequestSchema = z
  .object({
    question: z.string().trim().min(3).max(500),
    match: z
      .object({
        id: z.string().min(1).max(40),
        league: z.string().trim().min(1).max(160),
        home: z.string().trim().min(1).max(100),
        away: z.string().trim().min(1).max(100),
        live: z.literal(true),
        score: z.object({
          home: z.number().int().min(0).max(99),
          away: z.number().int().min(0).max(99),
        }),
        minute: z.number().int().min(0).max(200).nullable(),
        period: z.string().trim().max(100),
        odds: z.object({
          home: z.number().gt(1).max(1000),
          draw: z.number().gt(1).max(1000),
          away: z.number().gt(1).max(1000),
        }),
        // Every other option shown for the match, so answers are not limited to 1/N/2.
        options: z
          .array(z.object({ label: z.string().trim().min(1).max(120), odd: z.number().gt(1).max(1000) }).strict())
          .max(60)
          .default([]),
      })
      .strict(),
  })
  .strict();

export type MatchAssistantRequest = z.infer<typeof matchAssistantRequestSchema>;
