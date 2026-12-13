import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { createFileRoute } from "@tanstack/react-router";

import { matchAssistantRequestSchema } from "@/lib/match-assistant";

const GENERIC_ERROR = "L’assistant est momentanément indisponible. Réessayez dans un instant.";

export const Route = createFileRoute("/api/match-assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "La question envoyée est invalide." }, { status: 400 });
        }

        const parsed = matchAssistantRequestSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Posez une question de 3 à 500 caractères sur un match en direct." },
            { status: 400 },
          );
        }

        const { question, match } = parsed.data;
        const snapshot = {
          competition: match.league,
          equipeDomicile: match.home,
          equipeExterieure: match.away,
          score: `${match.score.home}:${match.score.away}`,
          minute: match.minute,
          periode: match.period || "non précisée",
          cotesDecimales: {
            "1_victoire_domicile": match.odds.home,
            N_match_nul: match.odds.draw,
            "2_victoire_exterieure": match.odds.away,
          },
          autresOptions: match.options.map((option) => ({ option: option.label, cote: option.odd })),
        };

        try {
          const stream = await streamResponse({
            model: "openai/gpt-6.1-sol",
            instructions:
              "Tu es l’assistant Foot Tv pour les supporters. Réponds toujours en français, clairement, sans balises Markdown et en moins de 180 mots. Explique la question à partir uniquement de l’instantané fourni : score, minute, période, cotes 1/N/2 et autres options listées (double chance, handicaps, totaux de buts). Un handicap ajoute ou retire des buts au score final de l’équipe nommée ; un total compare le nombre de buts à la ligne indiquée. Une cote décimale plus basse indique une probabilité implicite plus élevée selon le bookmaker, jamais une certitude. Si tu calcules des probabilités, précise qu’elles sont implicites et incluent la marge du bookmaker. N’invente aucun buteur, événement, statistique, historique ou état du match absent des données. Ne présente pas la minute comme une durée réglementaire du football réel : il s’agit d’un match FIFA 3x3. Ne donne pas de conseil de pari et termine par rappeler brièvement que les cotes ne garantissent pas le résultat. Si la question sort de ces données, indique simplement la limite.",
            input: [
              {
                role: "user",
                content: `Question du supporter : ${question}\n\nInstantané du match FIFA 3x3 :\n${JSON.stringify(snapshot)}`,
              },
            ],
            reasoning: { effort: "low" },
            max_output_tokens: 600,
            text: { verbosity: "low" },
          });

          return stream.toResponse({
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (error) {
          if (error instanceof GatewayError) {
            console.error("Assistant Foot Tv indisponible", error.toJSON());
            return Response.json(
              { error: GENERIC_ERROR },
              { status: error.code === "rate_limited" ? 429 : 503 },
            );
          }
          console.error("Erreur inattendue de l’assistant Foot Tv", error);
          return Response.json({ error: GENERIC_ERROR }, { status: 500 });
        }
      },
    },
  },
});
