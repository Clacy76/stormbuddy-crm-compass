import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { acceptTeamInvite } from "@/lib/team.functions";
import { teamInviteNeedsDifferentAccount } from "@/lib/team-invites";
import { InvitedPasswordSetup } from "@/components/app/InvitedPasswordSetup";

export const Route = createFileRoute("/team-invite/$token")({
  head: () => ({ meta: [
    { title: "Accept team invitation — StormBuddy" },
    { name: "description", content: "Accept your email-bound StormBuddy company team invitation." },
    { property: "og:title", content: "Accept team invitation — StormBuddy" },
    { property: "og:description", content: "Accept your email-bound StormBuddy company team invitation." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex,nofollow" },
  ] }),
  component: TeamInviteAcceptance,
});

function TeamInviteAcceptance() {
  const { token } = Route.useParams();
  const accept = useServerFn(acceptTeamInvite);
  const started = useRef(false);
  const [state, setState] = useState<"checking" | "signin" | "accepting" | "accepted" | "error">("checking");
  const [message, setMessage] = useState("");
  const [sandbox, setSandbox] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState("");
  const [switching, setSwitching] = useState(false);
  const authPath = `/auth?redirect=${encodeURIComponent(`/team-invite/${token}`)}`;

  // Signing out first is required: /auth sends an already-signed-in user straight back here.
  const switchAccount = async () => {
    setSwitching(true);
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign(authPath);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { setState("signin"); return; }
      setSignedInEmail(data.user.email ?? "");
      setState("accepting");
      try {
        const result = await accept({ data: { token } });
        localStorage.setItem("sb-company", result.companyId);
        setSandbox(result.isSandbox);
        setState("accepted");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "This invitation could not be accepted");
        setState("error");
      }
    })();
  }, [accept, token]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-8">
      <section className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-sm">
        {state === "accepted" ? <div className="space-y-4">
          <CheckCircle2 className="mx-auto h-10 w-10 text-kpi-green" />
          <div><h1 className="mt-4 font-display text-2xl font-bold">You're on the {sandbox ? "sandbox " : ""}team</h1>
          <p className="mt-2 text-sm text-muted-foreground">{sandbox ? "Your access to the inviter's existing isolated workspace is saved. No live company, paid seat or supplier account was created." : "Your company access is saved. Open StormBuddy to start with the role your company assigned."}</p></div>
          <InvitedPasswordSetup />
          <Button asChild className="w-full"><Link to="/dashboard">Open StormBuddy</Link></Button>
        </div> : state === "error" ? <>
          <Mail className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="mt-4 font-display text-2xl font-bold">Invitation not accepted</h1>
          <p className="mt-2 text-sm text-muted-foreground">{message}</p>
          {signedInEmail && <p className="mt-3 rounded-md bg-muted p-2 text-xs text-muted-foreground">You are signed in as <strong className="text-foreground">{signedInEmail}</strong>. {teamInviteNeedsDifferentAccount(message) ? "This invitation belongs to a different email address. Sign out, then sign in or set up the invited email." : ""}</p>}
          <div className="mt-5 grid gap-2"><Button asChild variant="outline"><Link to="/dashboard">Back to StormBuddy</Link></Button><Button variant="ghost" disabled={switching} onClick={() => void switchAccount()}>{switching ? "Signing out…" : "Sign out and use the invited email"}</Button></div>
        </> : state === "signin" ? <>
          <Mail className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-4 font-display text-2xl font-bold">Your team invitation</h1>
          <p className="mt-2 text-sm text-muted-foreground">Use the exact email address that received this invitation. Existing users can sign in with a password; new users can verify their email with the invitation setup link.</p>
          <Button asChild className="mt-5 w-full"><a href={authPath}>Continue with invited email</a></Button>
        </> : <>
          <h1 className="mt-4 font-display text-2xl font-bold">{state === "accepting" ? "Accepting your invitation…" : "Checking your invitation…"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Verify the invited email and company access.</p>
        </>}
      </section>
    </main>
  );
}
