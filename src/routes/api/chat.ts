import { createFileRoute } from "@tanstack/react-router";
import { clearConversation, handleChat, loadConversation } from "@/lib/buddy.server";

// Stormy's assistant endpoint: POST streams the reply, GET loads the saved chat,
// DELETE wipes it.
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request),
      GET: async () => Response.json({ messages: await loadConversation() }),
      DELETE: async () => {
        await clearConversation();
        return Response.json({ ok: true });
      },
    },
  },
});
