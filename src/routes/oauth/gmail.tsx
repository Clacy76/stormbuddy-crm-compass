import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const privacyUrl = "https://newlook.stormbuddy.co/privacy";

export const Route = createFileRoute("/oauth/gmail")({
  head: () => ({
    meta: [
      { title: "StormBuddy Gmail Connection | Private Company Email" },
      { name: "description", content: "How StormBuddy connects each user's own Gmail or Google Workspace mailbox for private inbox sync, lead-linked conversations, and user-initiated email." },
      { property: "og:title", content: "StormBuddy Gmail Connection" },
      { property: "og:description", content: "Private-by-default Gmail access for StormBuddy CRM users, with explicit sharing and user-controlled deletion." },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://newlook.stormbuddy.co/oauth-app-logo.png" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:image", content: "https://newlook.stormbuddy.co/oauth-app-logo.png" },
    ],
    links: [{ rel: "canonical", href: "https://newlook.stormbuddy.co/oauth/gmail" }],
  }),
  component: GmailIntegrationPage,
});

function GmailIntegrationPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <a href="https://stormbuddy.co/" className="flex items-center gap-3" aria-label="StormBuddy public homepage">
            <img src="/oauth-app-logo.png" alt="StormBuddy" className="h-14 w-14 object-contain" />
            <span><span className="block text-lg font-extrabold tracking-tight">StormBuddy CRM</span><span className="text-sm text-muted-foreground">Construction Intelligence Platform</span></span>
          </a>
          <Button asChild variant="outline"><Link to="/auth">Sign in</Link></Button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium"><Mail className="h-4 w-4" /> Optional per-user mailbox connection</div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">Your Gmail, connected to your work—not your teammates’ private inboxes.</h1>
          <p className="mt-5 text-lg leading-8 text-muted-foreground">StormBuddy helps roofing companies manage leads, jobs, measurements, proposals, schedules, and customer communication. Each authorized user may connect their own Gmail or Google Workspace mailbox to view recent inbox and sent-message details, send or reply to customer email, and deliberately link a conversation to a CRM lead.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild><Link to="/privacy">Read privacy & Google data use <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link to="/account-privacy">Account & data deletion</Link></Button>
          </div>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CheckCircle2 className="h-5 w-5 text-primary" /> Read and sync</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">When you select Sync now, StormBuddy retrieves recent inbox and sent-message headers and snippets. The current integration does not download message bodies or inbox attachments.</CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CheckCircle2 className="h-5 w-5 text-primary" /> Send and reply</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">Email is sent only when you choose Send or Reply. You control recipients, subject, body, and any attachments. StormBuddy does not send email in the background through this connection.</CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 text-primary" /> Private by default</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">Only you can read your synced mailbox rows. A conversation becomes visible to authorized company users with lead access only after you explicitly share that thread to a lead.</CardContent></Card>
        </div>

        <section className="mt-12 rounded-xl border bg-card p-6 sm:p-8" aria-labelledby="control-heading">
          <h2 id="control-heading" className="text-2xl font-bold">You stay in control</h2>
          <div className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
            <p><strong className="text-foreground">Disconnect:</strong> revoke StormBuddy’s Google access and remove the encrypted connection handle. Saved mailbox copies are not silently presented as disconnected live data.</p>
            <p><strong className="text-foreground">Delete saved copies:</strong> the Email workspace includes a separately confirmed action to delete StormBuddy’s saved headers and snippets for your mailbox in the current company. This never deletes email from Google.</p>
            <p><strong className="text-foreground">No AI training or advertising use:</strong> Gmail data is not supplied to Stormy, used to train generalized AI models, sold, or used for advertising.</p>
          </div>
          <p className="mt-5 text-sm">Questions or deletion help: <a className="font-medium text-primary underline" href="mailto:support@stormbuddy.co">support@stormbuddy.co</a></p>
        </section>
      </div>

      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-2 px-5 py-5 text-sm text-muted-foreground">
          <a href="https://stormbuddy.co/" className="hover:text-foreground">StormBuddy homepage</a>
          <Link to="/privacy" className="hover:text-foreground">Privacy policy</Link>
          <Link to="/account-privacy" className="hover:text-foreground">Account deletion</Link>
          <a href={privacyUrl} className="sr-only">Canonical StormBuddy privacy policy</a>
        </div>
      </footer>
    </main>
  );
}
