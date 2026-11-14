import { createFileRoute, Link } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Secure sign-in — StormBuddy" },
    { name: "description", content: "Continue to StormBuddy secure email-link sign-in." },
    { property: "og:title", content: "Secure sign-in — StormBuddy" },
    { property: "og:description", content: "Continue to StormBuddy secure email-link sign-in." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SecureSignInRedirect,
});

function SecureSignInRedirect() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <section className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center">
        <MailCheck className="mx-auto h-8 w-8 text-primary" />
        <h1 className="mt-3 font-display text-xl font-bold">Use secure email sign-in</h1>
        <p className="mt-2 text-sm text-muted-foreground">Request a one-time sign-in link for the email attached to your company account or invitation.</p>
        <Button asChild className="mt-5 w-full"><Link to="/auth">Continue to secure sign-in</Link></Button>
      </section>
    </main>
  );
}
