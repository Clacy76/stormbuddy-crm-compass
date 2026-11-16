import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SupportInbox } from "@/components/app/SupportInbox";
import { getPlatformSupportInbox, replySupportTicket } from "@/lib/support.functions";

export const Route = createFileRoute("/_authenticated/super-admin_/support")({
  head: () => ({ meta: [
    { title: "Support Queue — StormBuddy Super Admin" },
    { name: "description", content: "Review and reply to real company support requests with tenant-aware staff notes." },
    { property: "og:title", content: "Support Queue — StormBuddy Super Admin" },
    { property: "og:description", content: "Authorized StormBuddy support request review." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PlatformSupport,
});

function PlatformSupport() {
  const queryClient = useQueryClient();
  const inbox = useQuery({ queryKey: ["platform-support"], queryFn: () => getPlatformSupportInbox() });
  const reply = useServerFn(replySupportTicket);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform-support"] });
  return <div className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="flex items-center gap-3"><LifeBuoy className="h-7 w-7 text-primary" /><div><h1 className="text-xl font-bold">StormBuddy support queue</h1><p className="text-sm text-muted-foreground">Real company requests · Super Admin only</p></div></div><Button asChild variant="outline"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button></div></header>
    <main className="mx-auto max-w-7xl px-5 py-5">
      {inbox.isPending ? <p className="text-sm text-muted-foreground">Loading support requests…</p> : inbox.isError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-5"><p className="text-sm text-destructive">{inbox.error instanceof Error ? inbox.error.message : "Support queue could not be loaded"}</p><Button className="mt-3" variant="outline" onClick={() => void inbox.refetch()}>Try again</Button></div> : inbox.data && <SupportInbox tickets={inbox.data.tickets} messages={inbox.data.messages} userId={inbox.data.userId} staff={inbox.data.staff} onReply={async (ticketId, values) => { await reply({ data: { ticketId, ...values } }); await refresh(); }} />}
    </main>
  </div>;
}
