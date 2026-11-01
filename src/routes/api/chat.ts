import { createFileRoute } from "@tanstack/react-router";
import { authorizeChat, clearConversation, handleChat, loadConversation } from "@/lib/buddy.server";

// Stormy's assistant endpoint. Every call must carry the user's sign-in token and
// the company they are working in; membership is checked before anything runs.
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const a = await authorizeChat(request);
        return a instanceof Response ? a : handleChat(request, a);
      },
      GET: async ({ request }) => {
        const a = await authorizeChat(request);
        return a instanceof Response ? a : Response.json({ messages: await loadConversation(a) });
      },
      DELETE: async ({ request }) => {
        const a = await authorizeChat(request);
        if (a instanceof Response) return a;
        await clearConversation(a);
        return Response.json({ ok: true });
      },
    },
  },
});
