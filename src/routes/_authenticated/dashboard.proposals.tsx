import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, FileText, Mail, Plus, Printer, Trash2 } from "lucide-react";
import { ProposalDocument, printProposal } from "@/components/app/ProposalBuilder";
import { LeadEmail } from "@/components/app/PersonalMail";
import type { ProposalDetails } from "@/lib/proposal-builder";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { demoPageMeta } from "@/lib/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/proposals")({
  head: () => demoPageMeta("Proposals", "Proposals written from this workspace, with the photos they were built from."),
  /** ?open=<id> opens one proposal straight away; ?lead=<id> lets the page offer a way back into that lead. */
  validateSearch: (s: Record<string, unknown>): { open?: number; lead?: string } => {
    const n = Number(s["open"]);
    return {
      ...(Number.isFinite(n) && n > 0 ? { open: Math.trunc(n) } : {}),
      ...(typeof s["lead"] === "string" && s["lead"] ? { lead: s["lead"] } : {}),
    };
  },
  component: ProposalsPage,
});

type Proposal = {
  id: number;
  address: string;
  customer: string;
  summary: string;
  body: string;
  photos: unknown;
  details: ProposalDetails | null;
  lead_rec_id: string | null;
  created_at: string;
};

const photoNames = (p: Proposal) => (Array.isArray(p.photos) ? (p.photos as unknown[]).map(String) : []);

function ProposalsPage() {
  const queryClient = useQueryClient();
  const { active, userId } = useCompany();
  const companyId = active.companyId;
  const { open: openParam, lead: leadParam } = Route.useSearch();
  const [open, setOpen] = useState<number | null>(openParam ?? null);
  const [draft, setDraft] = useState<{ proposal: Proposal; key: number } | null>(null);

  // Arriving from a lead (?open=…) should show that proposal, not the whole list.
  useEffect(() => {
    if (openParam == null) return;
    setOpen(openParam);
    const t = setTimeout(() => document.getElementById(`proposal-print-${openParam}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    return () => clearTimeout(t);
  }, [openParam]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["proposals", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("proposals").select("*").eq("company_id", companyId).order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Proposal[];
    },
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("proposals").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Proposal deleted");
      queryClient.invalidateQueries({ queryKey: ["proposals"] });
    },
    onError: (e: Error) => toast.error(`Could not delete: ${e.message}`),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          {leadParam && <Link to="/dashboard/leads/$leadId" params={{ leadId: leadParam }} className="mb-1 inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />Back to this lead</Link>}
          <h2 className="font-display text-xl font-bold text-ink">Proposals</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Every proposal for your company. Build a designed proposal from any lead (Sales & Contracts tab), or ask Stormy to write one from roof photos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="demo">{data?.length ?? 0} saved</Badge>
          <Link to="/dashboard/leads" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Create from a lead</Link>
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading proposals…</p>}
      {error && <p className="rounded bg-destructive/10 px-3 py-2 text-sm text-destructive">{error.message}</p>}

      {!isLoading && !data?.length && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
          <FileText className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No proposals yet. Open a lead and use “Create a proposal”.</p>
        </div>
      )}

      <ul className="flex flex-col gap-3">
        {(data ?? []).map((p) => (
          <li key={p.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-ink">{p.address}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {p.customer || "No customer named"} · {new Date(p.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-1">
              {p.details && <Button variant="outline" size="sm" onClick={() => setOpen(open === p.id ? null : p.id)}><Eye className="h-4 w-4" />{open === p.id ? "Hide" : "View"}</Button>}
              {p.details && open === p.id && <Button variant="outline" size="sm" onClick={() => printProposal(`proposal-print-${p.id}`)}><Printer className="h-4 w-4" />Print / PDF</Button>}
              <Button variant="outline" size="sm" onClick={() => {
                if (!p.lead_rec_id) { toast.error("This proposal is not linked to a lead. Create a new proposal from the lead before emailing it."); return; }
                setDraft({ proposal: p, key: Date.now() });
              }}><Mail className="h-4 w-4" />Prepare email</Button>
              <Button variant="ghost" size="icon" onClick={() => remove.mutate(p.id)} aria-label={`Delete proposal for ${p.address}`}>
                <Trash2 className="h-4 w-4" />
              </Button>
              </div>
            </div>

            {p.summary && <p className="mt-2 text-sm font-medium text-ink-primary">{p.summary}</p>}
            {p.details && open === p.id ? <div id={`proposal-print-${p.id}`} className="mt-3"><ProposalDocument d={p.details} who={{ customer: p.customer, address: p.address }} company={active.name} date={new Date(p.created_at).toLocaleDateString()} /></div> : !p.details && (p.body?.trim()
              ? <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">{p.body}</p>
              : <p className="mt-2 rounded border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">This saved proposal has no content to open. Build a new one from the lead’s Sales &amp; Contracts tab, then delete this one.</p>)}

            {photoNames(p).length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Built from {photoNames(p).length} photo{photoNames(p).length === 1 ? "" : "s"}: {photoNames(p).join(", ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      {draft?.proposal.lead_rec_id && <section className="rounded-lg border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="font-display font-bold">Email proposal draft</h3><p className="text-xs text-muted-foreground">Review the recipient and editable proposal text. Nothing sends until you click Send and your mail provider accepts it.</p></div><Button variant="ghost" size="sm" onClick={() => setDraft(null)}>Close</Button></div>
        <LeadEmail key={draft.key} companyId={companyId} leadId={draft.proposal.lead_rec_id} userId={userId} proposalId={draft.proposal.id} initialSubject={`Proposal for ${draft.proposal.address}`} initialBody={draft.proposal.body || draft.proposal.summary || `Your proposal for ${draft.proposal.address} is ready for review.`} />
      </section>}
    </div>
  );
}
