import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { demoPageMeta } from "@/lib/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/proposals")({
  head: () => demoPageMeta("Proposals", "Proposals written from this workspace, with the photos they were built from."),
  component: ProposalsPage,
});

type Proposal = {
  id: number;
  address: string;
  customer: string;
  summary: string;
  body: string;
  photos: unknown;
  created_at: string;
};

const photoNames = (p: Proposal) => (Array.isArray(p.photos) ? (p.photos as unknown[]).map(String) : []);

function ProposalsPage() {
  const queryClient = useQueryClient();
  const companyId = useCompany().active.companyId;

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
          <h2 className="font-display text-xl font-bold text-ink">Proposals</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Everything Stormy wrote for you. Ask Stormy in the chat to build one — it needs photos of the roof and
            the damage first.
          </p>
        </div>
        <Badge variant="demo">{data?.length ?? 0} saved</Badge>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading proposals…</p>}
      {error && <p className="rounded bg-destructive/10 px-3 py-2 text-sm text-destructive">{error.message}</p>}

      {!isLoading && !data?.length && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
          <FileText className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No proposals yet. Open Stormy and ask for one.</p>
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
              <Button variant="ghost" size="icon" onClick={() => remove.mutate(p.id)} aria-label={`Delete proposal for ${p.address}`}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            {p.summary && <p className="mt-2 text-sm font-medium text-ink-primary">{p.summary}</p>}
            <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">{p.body}</p>

            {photoNames(p).length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Built from {photoNames(p).length} photo{photoNames(p).length === 1 ? "" : "s"}: {photoNames(p).join(", ")}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
