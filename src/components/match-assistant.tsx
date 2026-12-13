import { LoaderCircle, MessageCircleQuestion, Send, Square, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { readMatchAssistantStream, matchAssistantErrorMessage } from "@/lib/match-assistant-client";
import type { MatchAssistantRequest } from "@/lib/match-assistant";
import type { OddsMatch } from "@/lib/odds";

const DEFAULT_QUESTION = "Explique-moi le score, la minute et les cotes de ce match.";

export function MatchAssistant({ match }: { match: OddsMatch }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState(DEFAULT_QUESTION);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [controller, setController] = useState<AbortController | null>(null);

  const score = match.score;
  if (!match.live || !score) return null;

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3 || loading) return;

    const abortController = new AbortController();
    setController(abortController);
    setLoading(true);
    setError("");
    setAnswer("");

    const payload: MatchAssistantRequest = {
      question: trimmed,
      match: {
        id: match.id,
        league: match.league,
        home: match.home.name,
        away: match.away.name,
        live: true,
        score,
        minute: match.minute,
        period: match.period,
        odds: match.odds,
        options: match.options.slice(0, 60).map(({ label, odd }) => ({ label, odd })),
      },
    };

    try {
      const response = await fetch("/api/match-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(payload),
        signal: abortController.signal,
      });
      await readMatchAssistantStream(response, (delta) => setAnswer((current) => current + delta));
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setError("Réponse arrêtée.");
      } else {
        setError(matchAssistantErrorMessage);
      }
    } finally {
      setLoading(false);
      setController(null);
    }
  };

  return (
    <div className="mt-3 border-t border-border/70 pt-3">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="h-9 w-full justify-start rounded-xl px-3 text-xs font-semibold text-primary hover:bg-accent"
      >
        <MessageCircleQuestion aria-hidden="true" />
        {open ? "Masquer la question" : "Poser une question sur ce match"}
      </Button>

      {open && (
        <div className="mt-2 rounded-2xl bg-secondary/70 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            Assistant du match
          </div>
          <form onSubmit={ask} className="mt-3">
            <label htmlFor={`question-${match.id}`} className="sr-only">
              Votre question sur {match.home.name} contre {match.away.name}
            </label>
            <textarea
              id={`question-${match.id}`}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              minLength={3}
              maxLength={500}
              rows={3}
              disabled={loading}
              className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60 focus:ring-2 focus:ring-primary/10 disabled:opacity-70"
              placeholder="Que voulez-vous comprendre ?"
            />
            <div className="mt-2 flex justify-end">
              {loading ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => controller?.abort()}
                  className="rounded-xl"
                >
                  <Square aria-hidden="true" /> Arrêter
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  disabled={question.trim().length < 3}
                  className="rounded-xl"
                >
                  <Send aria-hidden="true" /> Demander
                </Button>
              )}
            </div>
          </form>

          {(loading || answer || error) && (
            <div className="mt-3 rounded-xl bg-card p-3" aria-live="polite" aria-busy={loading}>
              {loading && !answer && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <LoaderCircle className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                  Analyse du score, de la minute et des cotes…
                </p>
              )}
              {answer && <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{answer}</p>}
              {error && <p className="mt-2 text-xs leading-5 text-destructive">{error}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
