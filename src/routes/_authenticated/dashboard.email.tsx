import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, FileText, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";
import { useCompany } from "@/lib/company";
import { MailConnections } from "@/components/app/PersonalMail";
import { CompanyMailSettings } from "@/components/app/CompanyMailSettings";

export const Route = createFileRoute("/_authenticated/dashboard/email")({
  head: () => demoPageMeta("Email", "Send reviewed business documents from your own Gmail; replies stay in Gmail. Outlook reply sync is separate."),
  component: EmailPage,
});

function EmailPage() {
  const { active } = useCompany();
  if (!active.isSandbox) return <section className="max-w-3xl space-y-4 rounded-lg border border-border bg-card p-6">
    <div className="flex items-center gap-2"><Mail className="h-6 w-6 text-ink-primary" /><h2 className="font-display text-2xl font-bold">Email</h2></div>
    <CompanyMailSettings companyId={active.companyId} />
    <h3 className="font-display text-lg font-bold">My email</h3>
    <MailConnections companyId={active.companyId} />
    <p className="text-sm text-muted-foreground">Open a lead's Email section, attach a saved proposal PDF, or use Email PDF on saved estimates, invoices and contracts. Replies go to the address you send from. Signing links and team invitations still use the app's notification email.</p>
    <Button asChild variant="outline"><Link to="/dashboard/leads">Open leads</Link></Button>
  </section>;
  return <DemoSection title="Email · sandbox demonstration" intro="Illustrative mailbox only; no email is sent or received." action="Compose email" metrics={[
    { label: "Unread", value: "5", icon: Mail },
    { label: "Sent this week", value: "42", icon: Send },
    { label: "Open rate", value: "68%", icon: Eye },
    { label: "Templates", value: "12", icon: FileText },
  ]} rows={[
    { title: "Maria Delgado", detail: "Re: Inspection Tuesday at 9", status: "Unread" },
    { title: "Grace Okafor", detail: "Shingle color choices", status: "Replied" },
    { title: "Ben Whitaker", detail: "Proposal follow-up", status: "Sent" },
  ]} />;
}
