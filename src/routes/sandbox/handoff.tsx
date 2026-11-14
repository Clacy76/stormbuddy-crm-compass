import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { redeemSandboxHandoff } from "@/lib/sandbox-handoff.functions";

const KEY = "sb-sandbox-handoff";

export const Route = createFileRoute("/sandbox/handoff")({
  head: () => ({ meta: [
    { title: "Opening your partner sandbox | Storm Buddy CRM" },
    { name: "description", content: "Secure handoff from stormbuddy.co into an isolated Storm Buddy partner demo workspace." },
    { property: "og:title", content: "Storm Buddy partner sandbox" },
    { property: "og:description", content: "Secure handoff into an isolated demo workspace." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: Handoff,
});

function Handoff() {
  const navigate = useNavigate(); const redeem = useServerFn(redeemSandboxHandoff);
  const [msg, setMsg] = useState("Checking your secure sandbox link…"); const [needLogin, setNeedLogin] = useState(false); const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    const m = /token=([A-Za-z0-9_.-]+)/.exec(window.location.hash);
    if (m?.[1]) { sessionStorage.setItem(KEY, m[1]); history.replaceState(null, "", window.location.pathname); }
    const token = sessionStorage.getItem(KEY);
    if (!token) { setMsg("No sandbox link found. Start again at stormbuddy.co/sandbox."); return; }
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setNeedLogin(true); setMsg("Request a secure email link for the work email your code was issued to. Your sandbox link stays valid for about two minutes."); return; }
      try { await redeem({ data: { token } }); sessionStorage.removeItem(KEY); void navigate({ to: "/dashboard", replace: true }); }
      catch (e) { sessionStorage.removeItem(KEY); setMsg(e instanceof Error ? e.message : "Could not open the sandbox."); }
    })();
  }, [navigate, redeem]);
  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-5 text-foreground">
    <h1 className="font-display text-2xl font-bold">Partner sandbox</h1>
    <p role="status" className="text-muted-foreground">{msg}</p>
    {needLogin && <Button onClick={() => void navigate({ to: "/auth", search: { redirect: "/sandbox/handoff" } })}>Sign in to continue</Button>}
    <p className="text-xs text-muted-foreground">Isolated simulation with fictional data. No real orders, calls, texts or charges.</p>
  </main>;
}
