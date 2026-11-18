import { useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { readVoicePref } from "@/lib/stormy-voice";
import { sendLeadForm, type LeadFormCommand } from "@/lib/lead-form-bus";
import { clearVoiceNavigation, consumeVoiceNavigation, previewVoiceNavigation, type VoiceNavigationPreview, type VoiceNavigationProvider } from "@/lib/voice-navigation";
import { openExternal } from "@/lib/mobile";

type Caption = { role: "user" | "assistant"; text: string };

/** Talk to Stormy out loud. Answers from the user's own company; can open and fill the Add lead form by voice, other changes stay in the typed chat. */
export function StormyVoice({ compact = false }: { compact?: boolean } = {}) {
  const companyId = useCompany().active.companyId;
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [notice, setNotice] = useState("");
  const [thinking, setThinking] = useState(false);
  const [navigationPreview, setNavigationPreview] = useState<VoiceNavigationPreview | null>(null);
  const navigate = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const openConfirmedNavigation = async (token: string, provider: VoiceNavigationProvider) => {
    const confirmed = consumeVoiceNavigation(token, provider);
    if (!confirmed) { setNotice("This navigation preview expired. Ask Stormy to read the destination again."); return; }
    setNavigationPreview(null);
    try { await openExternal(confirmed.url); } catch { setNotice("Navigation could not be opened. Check that Google Maps or Waze is available."); }
  };
  function onEvent(event: LiveEvent) {
    if (event.type === "app.navigationPreview") {
      const preview = event as unknown as VoiceNavigationPreview & { type: string };
      setNavigationPreview(previewVoiceNavigation({ token: preview.token, destination: preview.destination, customer: preview.customer, google: preview.google, waze: preview.waze }));
      return;
    }
    if (event.type === "app.navigate") {
      const confirmed = event as unknown as { token?: string; provider?: VoiceNavigationProvider };
      if (confirmed.token && confirmed.provider) void openConfirmedNavigation(confirmed.token, confirmed.provider);
      return;
    }
    if (event.type === "app.leadForm") {
      const cmd = event as unknown as LeadFormCommand;
      if (path !== "/dashboard/leads" && cmd.action !== "cancel") void navigate({ to: "/dashboard/leads" });
      sendLeadForm({ action: cmd.action, fields: cmd.fields ?? {} });
      return;
    }
    if (event.type === "app.openLead") {
      const e = event as unknown as { leadId?: string; section?: string };
      if (e.leadId) void navigate({ to: "/dashboard/leads/$leadId", params: { leadId: e.leadId }, search: e.section === "measurements" ? { measurements: true } : {} } as never);
      return;
    }
    if (event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
      const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
      const raw = (event as unknown as { delta?: unknown }).delta;
      const delta = typeof raw === "string" ? raw : "";
      if (!delta) return;
      if (role === "assistant") setThinking(false);
      setCaptions((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === role) next[next.length - 1] = { role, text: last.text + delta };
        else next.push({ role, text: delta });
        return next.slice(-8);
      });
    }
    if (event.type === "app.delegation.pending") setThinking(true);
    if (event.type === "app.greeting.error") setNotice("Stormy's greeting didn't come through — just start talking.");
  }
  const call = useLiveVoice({
    onEvent,
    startData: async () => {
      const { data } = await supabase.auth.getSession();
      return { token: data.session?.access_token ?? "", companyId, ...readVoicePref() };
    },
  });
  const active = ["connecting", "connected", "stopping"].includes(call.status);
  const navigationCard = navigationPreview && <div className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-3" role="group" aria-label="Confirm voice navigation"><p className="text-xs font-semibold">Confirm destination: {navigationPreview.destination}</p><p className="mt-1 text-xs text-muted-foreground">Stormy has not opened navigation yet. Confirm only when parked safely.</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={() => void openConfirmedNavigation(navigationPreview.token, "google")}>Google Maps</Button><Button size="sm" variant="outline" onClick={() => void openConfirmedNavigation(navigationPreview.token, "waze")}>Waze</Button><Button size="sm" variant="ghost" onClick={() => { clearVoiceNavigation(); setNavigationPreview(null); }}>Cancel</Button></div></div>;
    if (compact) return (
    <div aria-label="Talk to Stormy" className="border-t border-border bg-muted/30 px-3 py-2">
      <audio ref={call.audioRef} controls className="sr-only" aria-label="Stormy audio" />
      {!active ? (
        <Button size="sm" className="w-full" onClick={() => { setCaptions([]); setNotice(""); setThinking(false); call.start(); }}><Mic className="mr-1 h-4 w-4" />Talk with Stormy</Button>
      ) : (
        <div className="flex items-center gap-2">
          <p role="status" className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{call.status === "connecting" ? "Connecting — allow your microphone…" : call.status === "stopping" ? "Ending…" : call.muted ? "Muted" : thinking ? "Checking your records…" : "Just talk — Stormy answers when you pause"}</p>
          <Button size="sm" variant="outline" disabled={call.status !== "connected"} aria-pressed={call.muted} onClick={() => call.setMuted(!call.muted)} aria-label={call.muted ? "Unmute" : "Mute"}>{call.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</Button>
          <Button size="sm" variant="destructive" disabled={call.status === "stopping"} onClick={call.stop}><PhoneOff className="mr-1 h-4 w-4" />End</Button>
        </div>
      )}
      {call.playbackBlocked && <Button size="sm" variant="outline" className="mt-2" onClick={call.resumePlayback}><Play className="mr-1 h-4 w-4" />Play Stormy's voice</Button>}
      {(notice || call.error) && <p role="alert" className="mt-1 text-xs text-destructive">{call.error || notice}</p>}
      {active && captions.length > 0 && <div aria-live="polite" className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs">{captions.slice(-4).map((c, i) => <p key={i}><span className="font-semibold">{c.role === "user" ? "You" : "Stormy"}: </span>{c.text}</p>)}</div>}
      {navigationCard}
    </div>
  );
  return (
    <section aria-label="Talk to Stormy" className="rounded-lg border border-border bg-card p-5 shadow-card">
      <audio ref={call.audioRef} controls className="sr-only" aria-label="Stormy audio" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-ink"><Volume2 className="h-5 w-5 text-ink-primary" />Talk to Stormy</h2>
          <p className="mt-1 text-sm text-muted-foreground">Press Start and just talk — Stormy answers when you pause, like a phone call. Ask about storms, leads, jobs, your calendar or your numbers. Stormy talks back. To add or change anything, type it in the chat so you can confirm it.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!active ? (
            <Button onClick={() => { setCaptions([]); setNotice(""); setThinking(false); call.start(); }}><Phone className="mr-1 h-4 w-4" />Start talking</Button>
          ) : (
            <>
              <Button variant="outline" disabled={call.status !== "connected"} aria-pressed={call.muted} onClick={() => call.setMuted(!call.muted)}>{call.muted ? <MicOff className="mr-1 h-4 w-4" /> : <Mic className="mr-1 h-4 w-4" />}{call.muted ? "Unmute" : "Mute"}</Button>
              <Button variant="destructive" disabled={call.status === "stopping"} onClick={call.stop}><PhoneOff className="mr-1 h-4 w-4" />End</Button>
            </>
          )}
        </div>
      </div>
      {active && <p role="status" className="mt-3 text-sm text-muted-foreground">{call.status === "connecting" ? "Connecting — please allow microphone access…" : call.status === "stopping" ? "Ending…" : call.muted ? "Live — microphone muted" : thinking ? "Stormy is checking your records…" : "Live — Stormy is listening"}</p>}
      {call.playbackBlocked && <Button variant="outline" className="mt-3" onClick={call.resumePlayback}><Play className="mr-1 h-4 w-4" />Play Stormy's voice</Button>}
      {notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
      {call.error && <p role="alert" className="mt-3 text-sm text-destructive">{call.error}</p>}
      {navigationCard}
      {captions.length > 0 && (
        <div aria-label="Conversation captions" aria-live="polite" className="mt-4 max-h-72 space-y-2 overflow-y-auto border-l-2 border-primary pl-4">
          {captions.map((c, i) => <p key={i} className="text-sm leading-6"><span className="font-semibold">{c.role === "user" ? "You" : "Stormy"}: </span>{c.text}</p>)}
        </div>
      )}
    </section>
  );
}
