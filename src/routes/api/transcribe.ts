import { createFileRoute } from "@tanstack/react-router";
import { authorizeChat } from "@/lib/buddy.server";

const MAX_BYTES = 20 * 1024 * 1024;

// Turns a voice recording from Stormy's microphone into text. Signed-in company members only.
export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const a = await authorizeChat(request);
        if (a instanceof Response) return a;
        const len = Number(request.headers.get("content-length") ?? "0");
        if (len > MAX_BYTES + 64 * 1024) return Response.json({ error: "Recording is too long. Keep it under about 10 minutes." }, { status: 413 });
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File) || !file.size || file.size > MAX_BYTES || !file.type.startsWith("audio/")) {
          return Response.json({ error: "No usable recording received." }, { status: 400 });
        }
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return Response.json({ error: "Voice is not configured." }, { status: 500 });
        const out = new FormData();
        out.append("model", "openai/gpt-transcribe");
        out.append("file", file, file.name || "recording.wav");
        out.append("response_format", "json");
        out.append("stream", "true");
        const upstream = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
          method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: out, signal: request.signal,
        });
        return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" } });
      },
    },
  },
});
