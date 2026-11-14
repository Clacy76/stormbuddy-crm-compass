import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FlaskConical, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { PartnerAccessCodes } from "@/components/app/PartnerAccessCodes";
import { QxoEnrollmentControls } from "@/components/app/QxoEnrollmentControls";
import { sandboxInviteEmailAllowed } from "@/lib/sandbox-rules";

export const Route = createFileRoute("/_authenticated/super-admin_/sandbox")({
  head: () => ({ meta: [{ title: "QXO Partner Sandbox — StormBuddy Admin" }, { name: "description", content: "Issue QXO demo logins, reset demo data and review demo analytics and feedback." }, { property: "og:title", content: "QXO Partner Sandbox — StormBuddy Admin" }, { property: "og:description", content: "Protected QXO partner demo administration." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: SandboxAdmin,
});

type Invite = { code: string; rep_name: string; rep_email: string; expires_at: string; used_at: string | null; company_id: string | null; allow_forwarding: boolean };
type Rep = { user_id: string; company_id: string; rep_name: string; created_at: string };
type Ev = { user_id: string; event: string; detail: Record<string, unknown>; created_at: string };
type Fb = { id: string; user_id: string; kind: string; rating: number | null; message: string; referral_name: string; referral_company: string; referral_contact: string; created_at: string };

function SandboxAdmin() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [inv, setInv] = useState<Invite[]>([]); const [reps, setReps] = useState<Rep[]>([]); const [ev, setEv] = useState<Ev[]>([]); const [fb, setFb] = useState<Fb[]>([]);
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [partner, setPartner] = useState<"SRS" | "ABC">("SRS");
  const [forwardable, setForwardable] = useState(false); const [days, setDays] = useState("30");
  const load = useCallback(async () => {
    const { data: admin } = await supabase.rpc("is_super_admin"); setOk(!!admin); if (!admin) return;
    const [a, b, c, d] = await Promise.all([
      supabase.from("sandbox_invites").select("code,rep_name,rep_email,expires_at,used_at,company_id,partner,allow_forwarding").order("created_at", { ascending: false }),
      supabase.from("sandbox_users").select("user_id,company_id,rep_name,created_at,partner,via_partner_code"),
      supabase.from("sandbox_events").select("user_id,event,detail,created_at").order("created_at", { ascending: false }).limit(2000),
      supabase.from("sandbox_feedback").select("*").order("created_at", { ascending: false }),
    ]);
    setInv((a.data ?? []) as Invite[]); setReps((b.data ?? []) as Rep[]); setEv((c.data ?? []) as Ev[]); setFb((d.data ?? []) as Fb[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (ok === null) return <p className="p-8">Loading…</p>;
  if (!ok) return <div className="mx-auto max-w-lg p-8"><h1 className="text-2xl font-bold">Platform admin required</h1><Button asChild variant="outline" className="mt-4"><Link to="/dashboard">Return to CRM</Link></Button></div>;

  const create = async () => {
    if (name.trim().length < 2) return void toast.error("Enter the rep's name");
    if (!sandboxInviteEmailAllowed({ accountEmail: email, invitedEmail: email, allowForwarding: forwardable })) return void toast.error("Enter the invited email, or explicitly allow forwarding");
    const expiryDays = Number(days);
    if (!Number.isInteger(expiryDays) || expiryDays < 1 || expiryDays > 90) return void toast.error("Expiry must be 1–90 days");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("sandbox_invites").insert({ rep_name: name.trim().slice(0, 80), rep_email: email.trim().slice(0, 160), partner, allow_forwarding: forwardable, expires_at: new Date(Date.now() + expiryDays * 86_400_000).toISOString(), created_by: u.user?.id ?? null });
    if (error) return void toast.error(error.message);
    setName(""); setEmail(""); setForwardable(false); toast.success("Demo code created — share it yourself; nothing was emailed"); void load();
  };
  const revokeInvite = async (invite: Invite) => {
    if (!confirm(`Revoke the unused demo code for ${invite.rep_name}?`)) return;
    const { error } = await supabase.from("sandbox_invites").delete().eq("code", invite.code).is("used_by", null);
    if (error) toast.error(error.message); else { toast.success("Unused invite revoked"); void load(); }
  };
  const reset = async (company: string) => {
    if (!confirm("Reset this rep's demo data?")) return;
    const { error } = await supabase.rpc("reset_sandbox_company", { _company: company });
    if (error) toast.error(error.message); else { toast.success("Demo reset"); void load(); }
  };
  const stats = (uid: string) => {
    const mine = ev.filter((e) => e.user_id === uid);
    const count = (k: string) => mine.filter((e) => e.event === k).length;
    const pages = new Set(mine.filter((e) => e.event === "page").map((e) => String(e.detail?.['path'] ?? "")));
    return { pages: pages.size, views: count("page"), stormy: count("stormy"), measures: count("measure"), orders: count("qxo_order"), phone: count("phone_demo"), blocked: count("blocked"), tour: mine.some((e) => e.event === "tour_done"), last: mine[0]?.created_at };
  };
  return (
    <div className="mx-auto max-w-6xl space-y-8 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><FlaskConical className="h-8 w-8 text-primary" /><div><h1 className="text-2xl font-bold">Partner Sandbox (QXO · SRS · ABC)</h1><p className="text-sm text-muted-foreground">Each rep gets a private demo company with fictional data. Charges, emails, texts, real phone calls, supplier orders and paid lookups are blocked on the server. The AI Phone demo is simulated only.</p></div></div><Button asChild variant="outline"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button></div>
      <QxoEnrollmentControls />
      <PartnerAccessCodes reps={reps as (Rep & { partner?: string; via_partner_code?: boolean })[]} lastActive={(uid) => stats(uid).last} onReset={(c) => void reset(c)} />
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className="font-bold">Issue a non-QXO single-use demo login code</h2>
        <div className="flex flex-wrap gap-2"><select aria-label="Partner" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={partner} onChange={(e) => setPartner(e.target.value as "SRS" | "ABC")}><option>SRS</option><option>ABC</option></select><Input className="max-w-xs" aria-label="Rep name" placeholder="Rep name" value={name} onChange={(e) => setName(e.target.value)} /><Input className="max-w-xs" aria-label="Invited email" type="email" placeholder="Invited work email" required={!forwardable} value={email} onChange={(e) => setEmail(e.target.value)} /><Input className="w-28" aria-label="Invite expiry days" type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} /><Button onClick={() => void create()}>Create code</Button></div>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={forwardable} onChange={(e) => setForwardable(e.target.checked)} /><span>Allow forwarding to another new login. Leave off to lock this single-use code to the invited email. QXO reps use the verified-email controls above instead.</span></label>
        <p className="text-xs text-muted-foreground">Non-QXO rep steps: open /sandbox/redeem → enter the SRS- or ABC- code and work email → verify the email link (or use an existing password) → open the isolated training workspace. Personal codes are single-use and expire after the number of days entered above. Existing company accounts and platform admins can't use a demo code. Creating a code itself sends nothing.</p>
        <div className="divide-y divide-border text-sm">{inv.filter((i) => (i as any).partner !== "QXO").map((i) => <div key={i.code} className="flex flex-wrap items-center gap-3 py-2"><code className="font-mono font-semibold">{i.code}</code><Badge variant="outline">{(i as any).partner ?? "QXO"}</Badge><span className="text-xs text-muted-foreground">expires {new Date(i.expires_at).toLocaleDateString()}</span><span>{i.rep_name}</span><span className="text-muted-foreground">{i.rep_email || "Any new login"}</span><Badge variant="outline">{i.allow_forwarding ? "Forwarding allowed" : "Email locked"}</Badge><Badge variant={i.used_at ? "secondary" : "outline"}>{i.used_at ? "Used" : new Date(i.expires_at) < new Date() ? "Expired" : "Unused"}</Badge>{!i.used_at && <Button size="sm" variant="outline" onClick={() => void revokeInvite(i)}>Revoke</Button>}</div>)}{!inv.length && <p className="py-2 text-muted-foreground">No codes yet.</p>}</div>
      </section>
      <section className="space-y-3"><h2 className="font-bold">Rep activity</h2>
        <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><thead className="bg-muted/50 text-left"><tr>{["Rep", "Partner", "Joined", "Last active", "Pages", "Stormy", "Measures", "Demo orders", "Phone demos", "Blocked actions", "Tour", ""].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{reps.map((r) => { const s = stats(r.user_id); return <tr key={r.user_id} className="border-t border-border"><td className="p-2 font-medium">{r.rep_name}</td><td className="p-2">{(r as any).partner ?? "QXO"}</td><td className="p-2">{new Date(r.created_at).toLocaleDateString()}</td><td className="p-2">{s.last ? new Date(s.last).toLocaleString() : "—"}</td><td className="p-2">{s.pages} ({s.views} views)</td><td className="p-2">{s.stormy}</td><td className="p-2">{s.measures}</td><td className="p-2">{s.orders}</td><td className="p-2">{s.phone}</td><td className="p-2">{s.blocked}</td><td className="p-2">{s.tour ? "Done" : "—"}</td><td className="p-2"><Button size="sm" variant="outline" onClick={() => void reset(r.company_id)}><RotateCcw />Reset</Button></td></tr>; })}{!reps.length && <tr><td className="p-3 text-muted-foreground" colSpan={12}>No reps have joined yet.</td></tr>}</tbody></table></div>
      </section>
      <section className="space-y-3"><h2 className="font-bold">Feedback & referrals</h2>
        {fb.map((f) => <div key={f.id} className="rounded-lg border border-border p-3 text-sm"><div className="mb-1 flex gap-2"><Badge variant="secondary">{f.kind}</Badge><span className="text-muted-foreground">{reps.find((r) => r.user_id === f.user_id)?.rep_name ?? "Rep"} · {new Date(f.created_at).toLocaleString()}</span>{f.rating && <span>Rating {f.rating}/5</span>}</div>{f.kind === "feedback" ? <p>{f.message}</p> : <p>{f.referral_name} · {f.referral_company} · {f.referral_contact}</p>}</div>)}
        {!fb.length && <p className="text-sm text-muted-foreground">Nothing yet.</p>}
      </section>
    </div>
  );
}
