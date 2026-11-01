import { useEffect, useRef, useState } from "react";
import { Bot, Send, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { simulateAnswer, suggestedQuestions } from "@/lib/assistant";

interface Msg { role: "user" | "bot"; text: string; }

export function AskStormBuddy({ context, onEscalate, compact }: { context?: string; onEscalate: (lastQuestion: string) => void; compact?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "bot", text: "Hi! I'm the Ask StormBuddy demo assistant. I answer from a small sample knowledge base using simulated, rule-based replies — I'm not connected to an AI model or your account." }]);
  const [q, setQ] = useState("");
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Scrolling may return a value in some browser implementations or polyfills.
    // Do not forward it to React as an effect cleanup.
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, typing]);

  const ask = (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { role: "user", text }]);
    setQ("");
    setTyping(true);
    setTimeout(() => { setMsgs((m) => [...m, { role: "bot", text: simulateAnswer(text, context) }]); setTyping(false); }, 700);
  };
  const lastQ = [...msgs].reverse().find((m) => m.role === "user")?.text ?? "";

  return (
    <div className="flex h-full flex-col">
      <div className={`flex-1 space-y-3 overflow-y-auto p-3 ${compact ? "max-h-72" : "max-h-96"}`}>
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${m.role === "bot" ? "bg-electric text-primary-foreground" : "bg-muted"}`}>{m.role === "bot" ? <Bot className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}</span>
            <p className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.role === "user" ? "bg-navy text-navy-foreground" : "bg-muted text-foreground"}`}>{m.text}</p>
          </div>
        ))}
        {typing && <p className="pl-9 text-xs text-muted-foreground">StormBuddy is drafting a simulated reply…</p>}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-border p-3">
        {suggestedQuestions.map((s) => (
          <button key={s} onClick={() => ask(s)} className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs text-ink-primary hover:bg-primary/15">{s}</button>
        ))}
      </div>
      <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask StormBuddy…" />
        <Button type="submit" size="icon" aria-label="Send"><Send /></Button>
      </form>
      <Button variant="destructive" className="mx-3 mb-3" onClick={() => onEscalate(lastQ)}>Escalate to a human</Button>
    </div>
  );
}
