import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Scheduled: {"mode":"live"} refreshes the live NOAA MRMS hail layer; {"mode":"backfill"} stores the next missing day.
export const Route = createFileRoute("/api/public/jobs/hail-ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const body = (await request.json().catch(() => ({}))) as { mode?: string };
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { ingestLive, ingestDay, nextMissingDay } = await import("@/lib/mrms-ingest.server");
        try {
          if (body.mode === "live") return Response.json(await ingestLive(supabaseAdmin));
          if (body.mode === "backfill") {
            const day = await nextMissingDay(supabaseAdmin);
            const result = day ? await ingestDay(supabaseAdmin, day) : { done: true };
            // A transient source failure must be visible as a failed scheduled run, not HTTP 200 success.
            return Response.json(result, { status: "retry" in result && result.retry ? 503 : 200 });
          }
          return new Response("Unknown mode", { status: 400 });
        } catch (e) {
          console.error("hail ingest failed", e);
          return new Response(`Ingest failed: ${e instanceof Error ? e.message : String(e)}`, { status: 500 });
        }
      },
    },
  },
});
