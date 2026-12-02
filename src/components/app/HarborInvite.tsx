import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getHarborInviteState, issueHarborInvite, type HarborInviteState } from "@/lib/harborshield-invite.functions";
import type { HarborInviteBlocker } from "@/lib/harborshield-contract";

const BLOCKER_TEXT: Record<HarborInviteBlocker, string> = {
  portal_address: "the HarborShield 360 address is missing",
  signing_secret: "the shared signing secret has not been added",
  company_not_chosen: "no company has been chosen for the connection",
  other_company: "the connection is switched on for a different company",
};

/** Lead actions for the separate HarborShield 360 app. The link shown here only ever comes from HarborShield's signed invite service. */
export function HarborInvite({ companyId, leadId, label, address, email, onEmailChange, canEdit, onChanged }: { companyId: string; leadId: string; label: string; address: string; email: string; onEmailChange: (value: string) => void; canEdit: boolean; onChanged: () => void }) {
  const loadState = useServerFn(getHarborInviteState); const issue = useServerFn(issueHarborInvite);
  const [state, setState] = useState<HarborInviteState | null>(null);
  const [busy, setBusy] = useState<"send" | "copy" | null>(null);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => { try { setState(await loadState({ data: { companyId, leadId } })); } catch { setState(null); } }, [companyId, leadId, loadState]);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (send: boolean) => {
    setBusy(send ? "send" : "copy"); setNote("");
    try {
      const result = await issue({ data: { companyId, leadId, email, label, address, send } });
      if (!result.ok) {
        setLink("");
        const message = result.reason === "not_set_up" ? "HarborShield 360 invitations are not switched on for this company yet. Nothing was sent."
          : result.reason === "refused" ? "The homeowner ended this connection in HarborShield 360. They must approve it again there; no new link can be created from here."
          : result.reason === "untrusted_link" ? "HarborShield 360 returned a link that did not match its own address, so it was not used. Nothing was sent."
          : "HarborShield 360 did not confirm the invitation, so no link was created and nothing was sent. Try again in a few minutes.";
        setNote(message); toast.error(message);
      } else if (result.stage === "linked") {
        setLink("");
        const message = `This homeowner already accepted with their confirmed email. No new invitation is needed; they sign in at ${result.portalOrigin}.`;
        setNote(message); toast.success("Homeowner is already connected in HarborShield 360");
      } else {
        setLink(result.inviteUrl);
        if (!send) {
          const copied = await navigator.clipboard?.writeText(result.inviteUrl).then(() => true).catch(() => false);
          toast.success(copied ? "HarborShield 360 link copied" : "HarborShield 360 link ready below");
        } else if (result.email === "accepted") toast.success("Invitation email handed to the email service");
        else { setNote(result.emailNote ?? ""); toast.error(result.emailNote ?? "The invitation email was not sent"); }
      }
      onChanged();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The invitation could not be created";
      setNote(message); toast.error(message);
    } finally { setBusy(null); await refresh(); }
  };

  const ready = state !== null && state.blockers.length === 0;
  const stage = state?.stage;
  const badge = !state ? "Checking…" : stage === "not_set_up" ? "Not switched on" : stage === "not_invited" ? "Not invited" : stage === "link_ready" ? "Waiting for homeowner" : stage === "linked" ? "Email confirmed · connected" : stage === "enrolled" ? "Connected · property chosen" : "Ended by homeowner";
  const when = state?.emailAt ? new Date(state.emailAt).toLocaleString() : "";
  const emailLine = !state || stage === "not_set_up" || stage === "not_invited" ? ""
    : state.email === "accepted" ? `Invitation email handed to the email service ${when}. That is not proof it reached the inbox; if the homeowner cannot find it, check spam, send again or copy the link.`
    : state.email === "failed" ? `The last invitation email was not accepted by the email service (${when}). Send again, or copy the link and send it yourself.`
    : state.email === "blocked" ? "This address has opted out of or bounced Storm Buddy email, so no invitation email was sent. Copy the link and share it directly."
    : "No invitation email has been sent for this address. The link was only created.";
  const stageLine = stage === "link_ready" ? "The homeowner has not accepted yet. They open the link, sign in or create their HarborShield 360 account, confirm their email there, then accept."
    : stage === "linked" ? "The homeowner confirmed their email in HarborShield 360 and accepted. Chat starts once they choose their property there."
    : stage === "enrolled" ? "The homeowner is connected and has chosen their property."
    : stage === "ended" ? "The homeowner ended this connection in HarborShield 360. Only they can approve it again." : "";
  const done = stage === "linked" || stage === "enrolled" || stage === "ended";

  return (
    <section aria-label="Invite to HarborShield 360" className="space-y-2 rounded-md border border-border p-3">
      <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold">Invite to HarborShield 360 <Badge variant={stage === "linked" || stage === "enrolled" ? "success" : "secondary"}>{badge}</Badge>{state?.invitedEmail && stage !== "not_set_up" && <span className="text-xs font-normal text-muted-foreground">{state.invitedEmail}</span>}</h4>
      {state && !ready && <p role="status" className="text-xs text-muted-foreground">Invitations to the separate HarborShield 360 app are not switched on for this company yet: {state.blockers.map((b) => BLOCKER_TEXT[b]).join("; ")}. Until then nothing can be sent or copied from here, and no Storm Buddy sign-in link is used in its place.</p>}
      {ready && <p className="text-xs text-muted-foreground">Sends this homeowner's name and email to the HarborShield 360 app and creates their invitation there. The homeowner confirms their own email in HarborShield 360 before it can be accepted.</p>}
      {canEdit && (
        <div className="flex flex-wrap items-end gap-2">
          <Input aria-label="Homeowner email" className="w-64" type="email" placeholder="homeowner@email.com" value={email} onChange={(e) => onEmailChange(e.target.value)} />
          <Button size="sm" disabled={!ready || done || busy !== null || !email.includes("@")} onClick={() => run(true)}><Send />{busy === "send" ? "Sending…" : state && state.email !== "not_sent" && stage === "link_ready" ? "Send invitation again" : "Send invitation"}</Button>
          <Button size="sm" variant="outline" disabled={!ready || stage === "ended" || busy !== null || !email.includes("@")} onClick={() => run(false)}><Copy />{busy === "copy" ? "Getting link…" : "Copy HarborShield link"}</Button>
        </div>
      )}
      {stageLine && <p className="text-xs">{stageLine}</p>}
      {emailLine && !done && <p className="text-xs text-muted-foreground">{emailLine}</p>}
      {note && <p role="alert" className="text-xs text-destructive">{note}</p>}
      {link && <p className="break-all rounded bg-muted p-2 text-xs">{link} <span className="text-muted-foreground">· HarborShield 360 link · works only for {email} · expires in 14 days</span></p>}
    </section>
  );
}
