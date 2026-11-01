import { createFileRoute } from "@tanstack/react-router";
import { handleChat, loadConversation } from "@/lib/buddy.server";

// Buddy's assistant endpoint: POST streams the reply, GET loads the saved chat.
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request),
      GET: async () => Response.json({ messages: await loadConversation() }),
    },
  },
});
