const ASSISTANT_ERROR = "L’assistant est momentanément indisponible. Réessayez dans un instant.";

type AssistantStreamEvent = {
  type?: string;
  delta?: string;
};

/** Reads the gateway's native SSE events without exposing provider errors in the UI. */
export async function readMatchAssistantStream(
  response: Response,
  onText: (text: string) => void,
): Promise<void> {
  if (!response.ok) throw new Error(ASSISTANT_ERROR);
  if (!response.body) throw new Error(ASSISTANT_ERROR);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const consumeEvent = (block: string) => {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data || data === "[DONE]") return;

    let event: AssistantStreamEvent;
    try {
      event = JSON.parse(data) as AssistantStreamEvent;
    } catch {
      throw new Error(ASSISTANT_ERROR);
    }

    if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
      if (event.delta) onText(event.delta);
      return;
    }
    if (event.type === "error" || event.type === "response.failed" || event.type === "response.incomplete") {
      throw new Error(ASSISTANT_ERROR);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) consumeEvent(block);
    if (done) break;
  }
  if (buffer.trim()) consumeEvent(buffer);
}

export const matchAssistantErrorMessage = ASSISTANT_ERROR;
