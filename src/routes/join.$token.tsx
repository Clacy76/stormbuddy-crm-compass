import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { InvitedPasswordSetup } from "@/components/app/InvitedPasswordSetup";

export const Route = createFileRoute("/join/$token")({
  validateSearch: (s: Record<string, unknown>): { room?: string } => (s["room"] ? { room: "1" } : {}),
  head: () => ({ meta: [
    { title: "Join your project · HarborShield 360" },
    { name: "description", content: "Accept your contractor's invite to follow your project in HarborShield 360." },
    { property: "og:title", content: "Join your project · HarborShield 360" },
    { property: "og:description", content: "Follow your roofing project, photos and documents in HarborShield 360." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Join,
});

function Join() {
  const { token } = Route.useParams();
  const { room } = Route.useSearch();
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "signin" | "accept" | "accepted" | "error">("checking");
  const [reason, setReason] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { setState("signin"); return; }
      setState("accept");
    })();
  }, [token, room, navigate]);

  const accept = async () => {
    setState("checking");
    const { data: r, error } = await (room ? supabase.rpc("accept_room_invite", { _token: token }) : supabase.rpc("accept_homeowner_invite", { _token: token }));
    const res = r as { ok?: boolean; reason?: string } | null;
    if (error || !res?.ok) { setReason(res?.reason ?? "This invite couldn't be used."); setState("error"); return; }
    setState("accepted");
  };

  return (
    <main className="theme-harbor flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-ink-primary" />
        <h1 className="text-2xl font-extrabold">HarborShield 360</h1>
        {state === "checking" && <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Connecting your project…</p>}
        {state === "accept" && <><p className="text-sm text-muted-foreground">Accept this invitation to share project files, milestones and customer chat with your contractor in this CRM's homeowner portal. This does not authorize property monitoring or calls, texts or emails; those are separate optional choices.</p><Button className="w-full" onClick={accept}>Accept project invitation</Button></>}
        {state === "accepted" && <><p role="status" className="text-sm">Your project invitation is accepted.</p><InvitedPasswordSetup /><Button className="w-full" onClick={() => navigate({ to: "/home", replace: true })}>Open your project</Button></>}
        {state === "signin" && <>
          <p className="text-sm text-muted-foreground">Continue with the exact email attached to this invitation. Existing users can sign in with a password; new users can verify their email with the invitation setup link.</p>
          <Button asChild className="w-full"><Link to="/auth" search={{ redirect: `/join/${token}${room ? "?room=1" : ""}` }}>Continue with invited email</Link></Button>
        </>}
        {state === "error" && <p role="alert" className="text-sm text-destructive">{reason}</p>}
      </div>
    </main>
  );
}
