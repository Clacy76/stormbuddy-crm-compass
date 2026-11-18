import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { getProposalDeliveryOptions, saveProposalReplyTo } from "@/lib/proposal-email.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProposalReplyToSettings() {
  const { active } = useCompany();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: options } = useQuery({ queryKey: ["proposal-delivery-options", active.companyId], queryFn: () => getProposalDeliveryOptions({ data: { companyId: active.companyId } }) });
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setEmail(options?.replyTo ?? data.user?.email ?? ""));
  }, [active.companyId, options?.replyTo]);

  async function save() {
    setSaving(true);
    try {
      await saveProposalReplyTo({ data: { companyId: active.companyId, email } });
      await queryClient.invalidateQueries({ queryKey: ["proposal-delivery-options", active.companyId] });
      toast.success("Confirmed Reply-To saved for proposal delivery");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Reply-To could not be verified"); }
    finally { setSaving(false); }
  }

  return <Card id="proposal-email" className="scroll-mt-20">
    <CardHeader><CardTitle>Proposal email delivery</CardTitle><p className="text-xs text-muted-foreground">Storm Buddy sends from the verified platform sender with your company name. Replies go to this confirmed business address.</p></CardHeader>
    <CardContent className="space-y-3">
      <div><Label htmlFor="proposal-reply-to">Verified Reply-To</Label><Input id="proposal-reply-to" type="email" value={email} disabled={active.role !== "owner"} onChange={(event) => setEmail(event.target.value)} /></div>
      <p className="text-xs text-muted-foreground">For a no-message verification step, this must exactly match your confirmed sign-in email. To use a different business address, connect that Gmail or Outlook mailbox instead. No verification email is sent by this setting.</p>
      <p className="text-xs">Status: {options?.replyTo ? `Verified · ${options.replyTo}` : "Not configured — Storm Buddy fallback is blocked"}</p>
      {active.role === "owner" ? <Button disabled={saving || !email} onClick={() => void save()}>{saving ? "Verifying…" : "Verify and save Reply-To"}</Button> : <p className="text-xs text-muted-foreground">Only a company owner can change this setting.</p>}
    </CardContent>
  </Card>;
}
