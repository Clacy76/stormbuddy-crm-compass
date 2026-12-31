import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const privacyUrl = "https://newlook.stormbuddy.co/privacy";

export const Route = createFileRoute("/oauth/gmail")({
  head: () => ({
    meta: [
      { title: "StormBuddy Gmail Sending | Business Documents & PDFs" },
      { name: "description", content: "Connect your own Gmail or Workspace account to send reviewed business documents and PDFs. Replies stay in Gmail; no inbox reading or syncing." },
      { property: "og:title", content: "StormBuddy Gmail Connection" },
      { property: "og:description", content: "Send business documents from your own Gmail address. Replies stay in Gmail; no inbox access." },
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
          <a href="https://stormbuddy.co/" className="flex min-w-0 items-center gap-3" aria-label="StormBuddy public homepage">
            <img src="/oauth-app-logo.png" alt="StormBuddy" width={1983} height={793} fetchPriority="high" className="h-auto w-[116px] shrink-0 rounded-sm p-1 object-contain sm:w-[160px]" style={{ backgroundColor: "var(--brand-navy)" }} />
            <span className="min-w-0"><span className="block text-lg font-extrabold tracking-tight">StormBuddy CRM</span><span className="text-sm text-muted-foreground">Construction Intelligence Platform</span></span>
          </a>
          <Button asChild variant="outline"><Link to="/auth">Sign in</Link></Button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium"><Mail className="h-4 w-4" /> Optional per-user mailbox connection</div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">Send business documents from your Gmail.</h1>
          <p className="mt-5 text-lg leading-8 text-muted-foreground">Connect your own Gmail or Google Workspace account, authorize sending, review the connected address and send proposals, estimates, invoices, contracts and PDFs. Replies arrive in Gmail. StormBuddy does not read, search, receive, sync, manage or delete your Gmail messages. This send-only update is pending public release and owner-confirmed Google setup.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild><Link to="/privacy">Read privacy & Google data use <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link to="/account-privacy">Account & data deletion</Link></Button>
          </div>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CheckCircle2 className="h-5 w-5 text-primary" /> Authorize sending</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">Google permissions are sending plus your verified account email. No inbox access, drafts, mailbox management, name or avatar permissions are needed.</CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CheckCircle2 className="h-5 w-5 text-primary" /> Review and send</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">Choose the recipient, review content and PDF, and explicitly confirm Send. StormBuddy never switches to another sender automatically. Gmail accepting a request is not proof that the recipient received it.</CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 text-primary" /> Replies stay in Gmail</CardTitle></CardHeader><CardContent className="text-sm leading-6 text-muted-foreground">Open Gmail to read replies. This connection has no inbox sync, reply, search or thread-sharing controls. Your old saved records are retained under existing permissions.</CardContent></Card>
        </div>

        <section className="mt-12 rounded-xl border bg-card p-6 sm:p-8" aria-labelledby="control-heading">
          <h2 id="control-heading" className="text-2xl font-bold">You stay in control</h2>
          <div className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
            <p><strong className="text-foreground">Reconnect once:</strong> accounts connected before the send-only update need a new authorization. Narrower requested permissions do not prove old Google grants were revoked; review StormBuddy access in your Google Account separately.</p>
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
