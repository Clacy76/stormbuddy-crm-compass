import { createFileRoute } from "@tanstack/react-router";
import { appleAppSiteAssociation, parseAppIds } from "@/lib/mobile-policy";

// Universal-links file for the iOS app. App IDs (TEAMID.bundle.id) are owner-supplied via the IOS_APP_IDS secret;
// until set, this returns 404 so no app is associated by guesswork.
export const Route = createFileRoute("/.well-known/apple-app-site-association")({
  server: {
    handlers: {
      GET: async () => {
        const ids = parseAppIds(process.env["IOS_APP_IDS"]);
        if (!ids.length) return new Response("Not configured", { status: 404 });
        return new Response(JSON.stringify(appleAppSiteAssociation(ids)), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
      },
    },
  },
});
