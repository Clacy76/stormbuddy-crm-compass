import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "StormBuddy Privacy Policy & Google API Data Use" },
      { name: "description", content: "StormBuddy privacy practices for CRM accounts, company records, Gmail and Google Workspace data, AI use, sharing, retention, disconnection, and deletion." },
      { property: "og:title", content: "StormBuddy Privacy Policy & Google API Data Use" },
      { property: "og:description", content: "How StormBuddy handles account, company, and connected Google mailbox data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://newlook.stormbuddy.co/privacy" }],
  }),
  component: PrivacyPolicy,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3"><h2 className="text-xl font-bold tracking-tight">{title}</h2><div className="space-y-3 text-sm leading-7 text-muted-foreground">{children}</div></section>;
}

function PrivacyPolicy() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4">
          <Link to="/oauth/gmail" className="flex items-center gap-3"><img src="/icon-512.png" alt="" className="h-11 w-11 object-contain" /><span className="font-extrabold">StormBuddy CRM</span></Link>
          <Button asChild variant="outline" size="sm"><Link to="/oauth/gmail">Gmail connection</Link></Button>
        </div>
      </header>
      <article className="mx-auto max-w-4xl space-y-9 px-5 py-10 sm:py-14">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Effective November 16, 2026</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Privacy Policy & Google API Data Use</h1>
          <p className="mt-4 leading-7 text-muted-foreground">This policy describes the current StormBuddy CRM service at newlook.stormbuddy.co, including its optional Gmail and Google Workspace connection. It distinguishes information belonging to a company workspace from information in a user’s private mailbox.</p>
        </div>

        <Section title="Who StormBuddy serves and what it processes">
          <p>StormBuddy is a business CRM for roofing and construction companies. It processes account identifiers and sign-in information; company membership and role records; and business records entered or synchronized by authorized company users, such as leads, customers, jobs, appointments, proposals, documents, measurements, and communications.</p>
          <p>Company administrators control company membership and business-record permissions. A personal mailbox connection is separate: connecting a mailbox does not give a company owner or another teammate general access to that mailbox.</p>
        </Section>

        <Section title="Google permissions requested">
          <p>The current Gmail integration requests only these Gmail API permissions:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li><strong className="text-foreground">Gmail read-only</strong> (<code>gmail.readonly</code>): verify the connected Gmail address and, when you select Sync now, retrieve recent inbox and sent-message identifiers, headers, dates, thread identifiers, labels, and snippets.</li>
            <li><strong className="text-foreground">Gmail send</strong> (<code>gmail.send</code>): send a new message or reply only after you choose the recipients, content, optional attachments, and Send or Reply action.</li>
          </ul>
          <p>StormBuddy does not request Gmail modify, permanent-delete, settings, or full-mailbox permissions for this integration. It does not request separate Google profile name or avatar scopes. The connected email address is obtained from Gmail’s profile response.</p>
        </Section>

        <Section title="How Gmail data is used">
          <ul className="list-disc space-y-2 pl-5">
            <li>Display the connected address and recent private mailbox rows to the user who connected the mailbox.</li>
            <li>Send or reply to email at that user’s explicit action.</li>
            <li>Link a conversation to a CRM lead only when the mailbox owner explicitly shares that thread.</li>
            <li>Maintain connection, reconnect, sharing, and deletion state needed to operate those features.</li>
          </ul>
          <p>The current sync retrieves metadata and snippets, not message bodies or inbox attachments. Attachments are processed only when the user selects files for an outgoing email. StormBuddy does not use Gmail data for advertising, sell Gmail data, or use it to make eligibility or credit decisions.</p>
        </Section>

        <Section title="Private mailboxes and explicit thread sharing">
          <p>Saved mailbox rows are private to the mailbox owner by default. When the owner shares a thread to a lead, StormBuddy stores the lead link and permits authorized members of that same company who have lead-view access to read the shared rows. Unsharing the thread removes that company visibility. Company membership and lead permissions are enforced by server-side database rules.</p>
          <p>A separate saved copy is maintained for each company workspace. Connecting the same mailbox in another company does not grant either company access to the other company’s private or shared CRM records.</p>
        </Section>

        <Section title="AI and human access">
          <p>Gmail mailbox rows are not supplied to Stormy, StormBuddy’s AI assistant, and are not used to train generalized AI models. Other clearly identified StormBuddy features may use AI on the information a user submits to those features; that does not include the connected Gmail mailbox store.</p>
          <p>StormBuddy does not allow general human reading of Gmail data. Limited access may occur only where necessary for a user-requested support or deletion matter, security or abuse prevention, or a legal obligation, subject to access controls and applicable policy.</p>
        </Section>

        <Section title="Storage, service providers, and transfers">
          <p>StormBuddy uses Lovable Cloud for application hosting, authentication, and database storage, and Lovable’s connector gateway to mediate Google OAuth and Gmail API requests. Google processes mailbox data under its own terms. StormBuddy stores the per-user connection handle encrypted with AES-256-GCM; provider access tokens remain with the connector gateway and are not returned to the browser.</p>
          <p>Information is transferred to these providers only as needed to provide the requested service. StormBuddy does not sell Gmail data. Company-authorized lead sharing is the explicit in-product sharing described above, not a transfer of the whole mailbox.</p>
        </Section>

        <Section title="Retention, disconnect, and deletion">
          <p><strong className="text-foreground">Disconnect</strong> asks Google/the connector service to revoke the connection and then removes StormBuddy’s encrypted connection handle. Previously synchronized mailbox copies are retained until the user deletes them or submits an account/data deletion request; they are not represented as continuing live access.</p>
          <p><strong className="text-foreground">Delete saved mailbox data</strong> is available in the Email workspace. After explicit confirmation, it deletes StormBuddy’s saved headers and snippets for the selected mailbox in the current company, including copies shared to leads. It does not delete any email from Gmail and does not disconnect the mailbox.</p>
          <p>To request broader personal-account or company-data deletion, use <Link to="/account-privacy" className="text-primary underline">Account Privacy & Deletion</Link> or contact support. Requests are recorded for review; deletion is not represented as immediate. Company business records may need to be retained for contracts, financial records, dispute resolution, security, or legal obligations. Deleting an account does not cancel a company subscription.</p>
        </Section>

        <Section title="Security and your choices">
          <p>StormBuddy uses authenticated server functions, tenant-scoped database rules, per-user mailbox ownership rules, encrypted connection handles, and explicit sharing controls. You can choose not to connect Gmail, sync only when you request it, share or unshare individual threads, disconnect, delete saved mailbox copies, or request account deletion.</p>
          <p>No online service can guarantee absolute security. If you believe an account or mailbox connection is unauthorized, disconnect it and contact StormBuddy support.</p>
        </Section>

        <Section title="Google API Services Limited Use disclosure">
          <p>StormBuddy’s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" className="text-primary underline" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          <p>If a future feature changes the type or purpose of Google data use, StormBuddy must update this policy and obtain any required consent before that expanded use.</p>
        </Section>

        <Section title="Contact and policy updates">
          <p>Privacy, support, and deletion questions: <a href="mailto:support@stormbuddy.co" className="font-medium text-primary underline">support@stormbuddy.co</a>.</p>
          <p>The effective date will be updated when this policy changes. Material changes to connected-Google-data use require the notices and consent described above.</p>
        </Section>

        <div className="flex flex-wrap gap-4 border-t pt-6 text-sm">
          <Link to="/oauth/gmail" className="text-primary underline">Gmail connection overview</Link>
          <Link to="/account-privacy" className="text-primary underline">Account & data deletion</Link>
          <a href="https://stormbuddy.co/" className="text-primary underline">StormBuddy public homepage</a>
        </div>
      </article>
    </main>
  );
}
