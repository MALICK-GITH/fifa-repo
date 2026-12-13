import { describe, expect, it, vi } from "vitest";

import { matchAssistantRequestSchema } from "@/lib/match-assistant";
import { readMatchAssistantStream } from "@/lib/match-assistant-client";

const validRequest = {
  question: "Que signifient les cotes ?",
  match: {
    id: "123",
    league: "FC 25. 3x3. Ligue de conférence",
    home: "Roma",
    away: "Olympiacos",
    live: true as const,
    score: { home: 2, away: 1 },
    minute: 4,
    period: "1ère mi-temps",
    odds: { home: 1.9, draw: 6.2, away: 2.4 },
    options: [{ label: "Plus de 14,5 buts", odd: 1.9 }],
  },
};

function sseResponse(events: unknown[]) {
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

describe("Match assistant request", () => {
  it("accepts a question with the complete live score and odds snapshot", () => {
    expect(matchAssistantRequestSchema.parse(validRequest)).toEqual(validRequest);
  });

  it("rejects a match that is not live", () => {
    const result = matchAssistantRequestSchema.safeParse({
      ...validRequest,
      match: { ...validRequest.match, live: false },
    });
    expect(result.success).toBe(false);
  });

  it("rejects questions longer than 500 characters", () => {
    expect(
      matchAssistantRequestSchema.safeParse({ ...validRequest, question: "a".repeat(501) }).success,
    ).toBe(false);
  });
});

describe("Match assistant stream", () => {
  it("joins text deltas and ignores lifecycle events", async () => {
    const onText = vi.fn();
    await readMatchAssistantStream(
      sseResponse([
        { type: "response.created" },
        { type: "response.output_text.delta", delta: "Roma mène " },
        { type: "response.output_text.delta", delta: "2 à 1." },
        { type: "response.completed" },
      ]),
      onText,
    );
    expect(onText.mock.calls.map(([text]) => text).join("")).toBe("Roma mène 2 à 1.");
  });

  it("preserves already delivered text but rejects a terminal provider error", async () => {
    const onText = vi.fn();
    await expect(
      readMatchAssistantStream(
        sseResponse([
          { type: "response.output_text.delta", delta: "Début de réponse" },
          { type: "error", message: "provider detail that must not reach the UI" },
        ]),
        onText,
      ),
    ).rejects.toThrow("L’assistant est momentanément indisponible.");
    expect(onText).toHaveBeenCalledWith("Début de réponse");
  });
});
