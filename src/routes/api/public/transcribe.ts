import { createFileRoute } from "@tanstack/react-router";
import {
  GatewayError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  transcribeAudioStream,
} from "@lovable.dev/ai-gateway";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/transcribe")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "transcribeVoiceNote",
        input: z.object({
          audioBase64: z.string().min(1400).max(900000),
          mimeType: z.enum(["audio/webm", "audio/mp4", "audio/ogg"]),
        }),
        output: z.object({ text: z.string().min(1).max(30000) }),
        handler: async ({ input }) => {
          try {
            const binary = atob(input.audioBase64);
            const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
            if (bytes.byteLength < 1024)
              throw apiError(400, "That recording was too short. Please record it again.");
            const audio = new File([bytes], `voice-note.${input.mimeType.split("/")[1]}`, {
              type: input.mimeType,
            });
            const stream = await transcribeAudioStream({
              model: "openai/gpt-transcribe",
              file: audio,
              response_format: "json",
            });
            let text = "";
            for await (const event of stream) {
              if (event.type === "transcript.text.delta") text += event.delta;
              if (event.type === "transcript.text.done") text = event.text;
            }
            if (!text.trim())
              throw apiError(422, "No speech was detected. Please try recording again.");
            return { text: text.trim() };
          } catch (error) {
            if (error instanceof Error && error.name === "ApiRouteError") throw error;
            if (error instanceof PaymentRequiredError)
              throw apiError(402, "AI credits are unavailable right now.");
            if (error instanceof PermissionDeniedError)
              throw apiError(403, "Voice transcription is not available for this request.");
            if (error instanceof RateLimitError)
              throw apiError(429, "Transcription is busy. Please try again shortly.");
            if (error instanceof GatewayError)
              throw apiError(429, "Transcription is busy. Your note is still here to retry.");
            throw error;
          }
        },
      }),
    ),
  },
});
