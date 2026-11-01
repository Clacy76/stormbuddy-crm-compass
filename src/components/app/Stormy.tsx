import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from "ai";
import { useNavigate } from "@tanstack/react-router";
import { Paperclip, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";

async function authHeaders(companyId: string): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "X-Company-Id": companyId };
}
import { useCrm } from "@/components/app/CrmContext";
import { markerFor } from "@/lib/storm-watch";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit, PromptInputButton, PromptInputHeader, PromptInputTools, usePromptInputAttachments } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import buddyIcon from "@/assets/buddy-storm.png";

/** Parts arrive as a wide union; this view only needs a few common fields. */
type AnyPart = { type: string; text?: string; filename?: string; mediaType?: string; state?: string; input?: unknown; output?: unknown; errorText?: string; toolName?: string };

const SUGGESTIONS = [
  "Has 124 Parkhurst Lane, Plano TX been hit by hail?",
  "What's the weather doing today?",
  "Which leads should I call first?",
  "Make me a proposal for 305 Pine Hollow Rd, Wylie",
];

const TOOL_TITLES: Record<string, string> = {
  checkHail: "Checking the storm reports",
  stormSummary: "Reading the weather tool",
  listLeads: "Looking at your leads",
  addLead: "Adding the lead",
  addJob: "Creating the job",
  openPage: "Opening that page",
  createProposal: "Writing the proposal",
};

const friendly = (name?: string) => (name && TOOL_TITLES[name]) || "Using a tool";

function photosIn(messages: UIMessage[]) {
  const names: string[] = [];
  for (const m of messages) {
    for (const p of m.parts as unknown as AnyPart[]) {
      if (p.type === "file" && (p.mediaType ?? "").startsWith("image")) names.push(p.filename ?? "photo");
    }
  }
  return names;
}

export function Stormy() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const crm = useCrm();
  const companyId = useCompany().active.companyId;
  const crmRef = useRef(crm);
  crmRef.current = crm;

  const { messages, sendMessage, status, error, stop, setMessages, addToolOutput } = useChat({
    id: "buddy",
    transport: new DefaultChatTransport({ api: "/api/chat", headers: () => authHeaders(companyId) }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    async onToolCall({ toolCall }) {
      if (toolCall.dynamic) return;
      const input = (toolCall.input ?? {}) as { name?: string; address?: string; customer?: string; page?: string; body?: string; summary?: string; source?: string; stage?: string };
      const text = (v?: string) => (typeof v === "string" ? v.trim() : "");
      const id = toolCall.toolCallId;
      const done = (output: unknown) => addToolOutput({ tool: toolCall.toolName, toolCallId: id, output });

      if (toolCall.toolName === "listLeads") {
        done(crmRef.current.leads.map((l) => ({ name: l.name, address: l.address, status: l.status, rep: l.rep, value: l.value, marker: markerFor(l) })));
        return;
      }

      if (toolCall.toolName === "addLead") {
        const leadId = `L-${Date.now().toString().slice(-6)}`;
        crmRef.current.setLeads((prev) => [{ id: leadId, name: text(input.name), address: text(input.address), source: text(input.source) || "Stormy", status: "New", value: 0, rep: "Unassigned", created: new Date().toISOString().slice(0, 10) }, ...prev]);
        toast.success(`${text(input.name)} added as a new lead`);
        done({ ok: true, id: leadId, name: text(input.name), address: text(input.address) });
        return;
      }

      if (toolCall.toolName === "addJob") {
        const jobId = `J-${Date.now().toString().slice(-4)}`;
        crmRef.current.setJobs((prev) => [{ id: jobId, customer: text(input.customer) || "New customer", address: text(input.address), type: text(input.stage) || "Full re-roof", stage: 0, crew: "Unassigned", value: 0, start: "TBD" }, ...prev]);
        toast.success(`Job ${jobId} created`);
        done({ ok: true, id: jobId, address: text(input.address) });
        return;
      }

      if (toolCall.toolName === "openPage") {
        navigate({ to: text(input.page) as "/dashboard" });
        done({ ok: true, opened: text(input.page) });
        return;
      }

      if (toolCall.toolName === "createProposal") {
        const photos = photosIn(messagesRef.current);
        if (!photos.length) {
          done({ ok: false, reason: "No photos attached yet. Ask the roofer to attach pictures of the roof and the damage, then try again." });
          return;
        }
        const { data, error: saveError } = await supabase
          .from("proposals")
          .insert({ company_id: companyId, address: text(input.address), customer: text(input.customer), summary: text(input.summary), body: text(input.body), photos })
          .select("id")
          .single();
        if (saveError) {
          done({ ok: false, reason: `Could not save the proposal: ${saveError.message}` });
          return;
        }
        toast.success("Proposal saved to Proposals");
        done({ ok: true, id: data.id, address: text(input.address), photosAttached: photos.length });
      }
    },
  });

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const busy = status === "submitted" || status === "streaming";

  // Bring the saved conversation back when the app opens.
  useEffect(() => {
    let alive = true;
    authHeaders(companyId)
      .then((headers) => fetch("/api/chat", { headers }))
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((j: { messages?: UIMessage[] }) => {
        if (alive && Array.isArray(j.messages) && j.messages.length) setMessages(j.messages);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setMessages, companyId]);

  const clearChat = async () => {
    setMessages([]);
    await fetch("/api/chat", { method: "DELETE", headers: await authHeaders(companyId) }).catch(() => {});
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close Stormy" : "Open Stormy"}
        className="fixed bottom-20 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-card shadow-lg transition hover:scale-105"
      >
        <img src={buddyIcon} alt="" loading="lazy" width={816} height={816} className="h-9 w-9" />
      </button>

      <section className={`fixed bottom-36 right-5 z-50 flex h-[68vh] w-[420px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl ${open ? "flex" : "hidden"}`}>
        <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
          <img src={buddyIcon} alt="" loading="lazy" width={816} height={816} className="h-7 w-7" />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink">Stormy</p>
            <p className="truncate text-[11px] text-muted-foreground">Storm checks, leads, jobs and proposals</p>
          </div>
          <button type="button" onClick={clearChat} aria-label="Clear the chat" className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close Stormy" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </header>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="gap-4 p-3">
            {messages.length === 0 && (
              <ConversationEmptyState className="gap-3">
                <img src={buddyIcon} alt="" loading="lazy" width={816} height={816} className="h-14 w-14" />
                <p className="max-w-[26ch] text-sm text-muted-foreground">Ask about a storm hit, add a lead, or get a proposal going.</p>
                <div className="flex w-full flex-col gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => sendMessage({ text: s })} className="rounded-lg border border-border px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted">
                      {s}
                    </button>
                  ))}
                </div>
              </ConversationEmptyState>
            )}

            {messages.map((m, mi) => (
              <Message key={`${m.id}-${mi}`} from={m.role}>
                <MessageContent>
                  {(m.parts as unknown as AnyPart[]).map((p, i) => {
                    const key = `${m.id}-${mi}-${i}`;
                    if (p.type === "text") {
                      if (!p.text) return null;
                      return m.role === "assistant" ? <MessageResponse key={key}>{p.text}</MessageResponse> : <span key={key} className="text-sm">{p.text}</span>;
                    }
                    if (p.type === "reasoning") return <p key={key} className="text-[11px] italic text-muted-foreground">Thinking…</p>;
                    if (p.type === "file") return <span key={key} className="w-fit rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">📷 {p.filename ?? "photo"}</span>;
                    if (p.type.startsWith("tool-")) {
                      const state = (p.state ?? "input-streaming") as never;
                      return (
                        <Tool key={key} defaultOpen={false} className="my-1">
                          <ToolHeader type={p.type as never} state={state} title={friendly(p.toolName ?? p.type.slice(5))} />
                          <ToolContent>
                            {p.input !== undefined && <ToolInput input={p.input} />}
                            {p.state === "output-available" && <ToolOutput output={p.output} errorText={undefined} />}
                            {p.state === "output-error" && <ToolOutput output={undefined} errorText={p.errorText ?? "The tool failed."} />}
                          </ToolContent>
                        </Tool>
                      );
                    }
                    return null;
                  })}
                </MessageContent>
              </Message>
            ))}

            {busy && !messages.some((m) => m.role === "assistant" && (m.parts as unknown as AnyPart[]).some((p) => p.type === "text" && p.text)) && (
              <Message from="assistant"><MessageContent><Shimmer className="text-sm">Thinking…</Shimmer></MessageContent></Message>
            )}
            {error && <p className="rounded bg-destructive/10 px-2 py-1 text-xs text-destructive">Stormy could not answer: {error.message}</p>}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <Composer
          busy={busy}
          onSubmit={(text, files) => sendMessage({ text, files: files as never })}
          onStop={stop}
        />
      </section>
    </>
  );
}

function Composer({ busy, onSubmit, onStop }: { busy: boolean; onSubmit: (text: string, files: unknown[]) => void; onStop: () => void }) {
  return (
    <PromptInput
      accept="image/*"
      multiple
      maxFiles={6}
      className="rounded-none border-t border-border"
      onSubmit={(m) => {
        const text = m.text.trim();
        if (!text && !m.files.length) return;
        onSubmit(text, m.files);
      }}
    >
      <AttachmentStrip />
      <PromptInputTextarea placeholder="Ask Stormy to do something…" className="min-h-16 text-sm" />
      <PromptInputFooter className="justify-between">
        <PromptInputTools>
          <AttachButton />
        </PromptInputTools>
        <PromptInputSubmit {...(busy ? { status: "streaming" as const } : {})} onStop={onStop} />
      </PromptInputFooter>
    </PromptInput>
  );
}

function AttachButton() {
  const { openFileDialog } = usePromptInputAttachments();
  return (
    <PromptInputButton type="button" tooltip="Attach roof photos" onClick={openFileDialog} aria-label="Attach roof photos">
      <Paperclip className="h-4 w-4" />
    </PromptInputButton>
  );
}

function AttachmentStrip() {
  const { files, remove } = usePromptInputAttachments();
  if (!files.length) return null;
  return (
    <PromptInputHeader>
      {files.map((f) => (
        <span key={f.id} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">
          📷 {f.filename ?? "photo"}
          <button type="button" onClick={() => remove(f.id)} aria-label={`Remove ${f.filename ?? "photo"}`} className="hover:text-foreground"><X className="h-3 w-3" /></button>
        </span>
      ))}
    </PromptInputHeader>
  );
}
