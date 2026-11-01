import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getSigningDocument, signDocument } from "@/lib/documents.functions";

export const Route = createFileRoute("/sign/$token")({
  head: () => ({ meta: [
    { title: "Review & sign · StormBuddy" }, { name: "description", content: "Review and sign your roofing document securely." },
    { property: "og:title", content: "Review & sign · StormBuddy" }, { property: "og:description", content: "Review and sign your roofing document securely." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: SignPage,
});

type Doc = Awaited<ReturnType<typeof getSigningDocument>>;

function SignPage() {
  const { token } = Route.useParams();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [mode, setMode] = useState<"drawn" | "typed">("typed");
  const [name, setName] = useState(""); const [typed, setTyped] = useState(""); const [agree, setAgree] = useState(false);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null); const drawing = useRef(false); const drew = useRef(false);

  useEffect(() => { getSigningDocument({ data: { token } }).then((d) => { setDoc(d); if ("signerName" in d) { setName(d.signerName); setTyped(d.signerName); } }).catch(() => setDoc({ state: "invalid" })); }, [token]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) * (e.currentTarget.width / r.width), (e.clientY - r.top) * (e.currentTarget.height / r.height)] as const; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { const c = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); c.lineWidth = 3; c.lineCap = "round"; c.strokeStyle = "#0f172a"; c.beginPath(); c.moveTo(x, y); drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const c = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); c.lineTo(x, y); c.stroke(); drew.current = true; };
  const clear = () => { const c = canvas.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); drew.current = false; };

  const submit = async () => {
    setErr("");
    if (mode === "drawn" && !drew.current) return setErr("Please draw your signature");
    setBusy(true);
    try {
      const signature = mode === "drawn" ? canvas.current!.toDataURL("image/png") : typed;
      const r = await signDocument({ data: { token, name, kind: mode, signature, agree } });
      setDone(r.signedAt);
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not sign"); } finally { setBusy(false); }
  };

  if (!doc) return <Shell><p className="text-muted-foreground">Loading document…</p></Shell>;
  if (doc.state === "invalid") return <Shell><h1 className="text-2xl font-bold">Link not valid</h1><p className="mt-2 text-muted-foreground">This signing link is invalid or was cancelled. Contact your roofer for a new one.</p></Shell>;
  if (doc.state === "expired") return <Shell><h1 className="text-2xl font-bold">Link expired</h1><p className="mt-2 text-muted-foreground">Ask {doc.company || "your roofer"} to send a new signing link.</p></Shell>;
  if (doc.state === "signed" || done) return <Shell><h1 className="text-2xl font-bold">Signed — thank you!</h1><p className="mt-2 text-muted-foreground">“{doc.title}” was signed {new Date(done || ("signedAt" in doc ? doc.signedAt ?? "" : "")).toLocaleString()}. {doc.company} has been notified in their dashboard.</p></Shell>;

  return (
    <Shell>
      <p className="text-sm text-muted-foreground">{doc.company} sent you a document</p>
      <h1 className="text-2xl font-bold">{doc.title}</h1>
      <div className="mt-4 max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-lg border bg-card p-4 text-sm leading-6">{doc.body}</div>
      <div className="mt-6 space-y-3 rounded-lg border bg-card p-4">
        <label className="block text-sm font-medium">Full legal name<input className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="flex gap-2 text-sm">
          {(["typed", "drawn"] as const).map((m) => <button key={m} onClick={() => setMode(m)} className={`rounded-md border px-3 py-1.5 ${mode === m ? "bg-primary text-primary-foreground" : ""}`}>{m === "typed" ? "Type signature" : "Draw signature"}</button>)}
        </div>
        {mode === "typed"
          ? <input aria-label="Typed signature" className="w-full rounded-md border bg-background px-3 py-3 font-serif text-2xl italic" value={typed} onChange={(e) => setTyped(e.target.value)} />
          : <div><canvas ref={canvas} width={600} height={180} className="w-full touch-none rounded-md border bg-background" onPointerDown={down} onPointerMove={move} onPointerUp={() => (drawing.current = false)} /><button onClick={clear} className="mt-1 text-xs underline">Clear</button></div>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />I agree to sign this document electronically and that my electronic signature is legally binding.</label>
        {err && <p className="text-sm text-destructive">{err}</p>}
        <button disabled={busy} onClick={submit} className="w-full rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Signing…" : "Sign document"}</button>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-background px-4 py-10 text-foreground"><div className="mx-auto max-w-2xl">{children}<p className="mt-8 text-center text-xs text-muted-foreground">Secured by StormBuddy</p></div></main>;
}
