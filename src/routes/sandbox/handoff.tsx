import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { redeemSandboxHandoff, requestSandboxHandoffSignIn } from "@/lib/sandbox-handoff.functions";
import { captureSandboxHandoffLocation } from "@/lib/sandbox-handoff-url";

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
  const navigate = useNavigate();
  const redeem = useServerFn(redeemSandboxHandoff);
  const requestLink = useServerFn(requestSandboxHandoffSignIn);
  const [msg, setMsg] = useState("Checking your secure sandbox link…");
  const [needLogin, setNeedLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const captured = captureSandboxHandoffLocation(window.location);
    if (captured.token) sessionStorage.setItem(KEY, captured.token);
    if (captured.cleanUrl !== currentUrl) history.replaceState(null, "", captured.cleanUrl);
    const token = sessionStorage.getItem(KEY);
    if (!token) { setMsg("No sandbox link found. Start again at stormbuddy.co/sandbox."); return; }
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setNeedLogin(true); setMsg("Use your existing email and password, or request a one-time link to the email attached to this handoff. The handoff expires five minutes after it was issued."); return; }
      try { await redeem({ data: { token } }); sessionStorage.removeItem(KEY); void navigate({ to: "/dashboard", replace: true }); }
      catch (e) { sessionStorage.removeItem(KEY); setMsg(e instanceof Error ? e.message : "Could not open the sandbox."); }
    })();
  }, [navigate, redeem]);

  const emailLink = async () => {
    const token = sessionStorage.getItem(KEY);
    if (!token) return;
    setBusy(true);
    try {
      const result = await requestLink({ data: { token } });
      setMsg(result.message);
      setNeedLogin(false);
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "The setup email could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-5 text-foreground">
    <h1 className="font-display text-2xl font-bold">Partner sandbox</h1>
    <p role="status" className="text-muted-foreground">{msg}</p>
    {needLogin && <div className="grid gap-2"><Button onClick={() => void navigate({ to: "/auth", search: { redirect: "/sandbox/handoff" } })}>Sign in with email and password</Button><Button variant="outline" disabled={busy} onClick={() => void emailLink()}>{busy ? "Sending…" : "Email me a one-time setup link"}</Button></div>}
    <p className="text-xs text-muted-foreground">Isolated simulation with fictional data. No real orders, calls, texts or charges. This supplier handoff is not required for normal CRM access.</p>
  </main>;
}
