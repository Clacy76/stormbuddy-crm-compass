import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { Link } from "@tanstack/react-router";
import {
  Activity, BadgeCheck, Banknote, Calculator, CalendarCheck, CalendarRange, ChevronRight,
  Download, DollarSign, FileSignature, Flag, Hourglass, ListTodo, Target, TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money } from "@/lib/finance-data";
import {
  calcCommission, canAdjustPay, commissionSeed, commissionTotal, earningsSummary, isCommissionSeedRecord, METHOD_LABEL,
  type Commission,
} from "@/lib/phase2";
import { useCrm } from "@/components/app/CrmContext";

const TODAY = new Date().toISOString().slice(0, 10);
import { downloadPayCsv, downloadPayExcel, downloadPayPdf, type PayInfo } from "@/lib/pay-export";
import { pct } from "@/components/app/P2";

type Row = Commission & { repUserId: string | null };

/** Guards the one-time demo seed so two mounts of this hook can't both insert it. */
const seedingCompanies = new Set<string>();

/** Commissions from the database. Reps only ever receive their own rows; managers get everyone's. */
export function useCommissions() {
  const { active } = useCompany();
  const [list, setList] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [hiddenSamples, setHiddenSamples] = useState(0);
  const reload = useCallback(async () => {
    const { data, error } = await supabase.from("commissions").select("id, rep_user_id, rep_name, data").eq("company_id", active.companyId).order("updated_at");
    if (error) { toast.error("Couldn't load commissions"); return; }
    let rows = data ?? [];
    if (!rows.length && active.isSandbox && canAdjustPay(active.role) && !seedingCompanies.has(active.companyId)) {
      seedingCompanies.add(active.companyId);
      const seed = commissionSeed.map(({ id: _id, ...c }) => ({ company_id: active.companyId, rep_name: c.rep, data: c as unknown as NonNullable<Json> }));
      const ins = await supabase.from("commissions").insert(seed).select("id, rep_user_id, rep_name, data");
      if (ins.error) toast.error("Couldn't prepare the sandbox commission examples");
      rows = ins.data ?? [];
    }
    const mapped = rows.map((r) => ({ ...(r.data as unknown as Commission), id: r.id, rep: r.rep_name, repUserId: r.rep_user_id }));
    const visible = active.isSandbox ? mapped : mapped.filter((row) => !isCommissionSeedRecord(row));
    setHiddenSamples(mapped.length - visible.length);
    setList(visible);
    setLoaded(true);
  }, [active.companyId, active.isSandbox, active.role]);
  useEffect(() => { void reload(); }, [reload]);
  return { list, loaded, reload, hiddenSamples };
}

const ruleText = (c: Commission) =>
  c.rule.method === "fixed" ? `${money(c.rule.fixed ?? 0)} flat`
  : c.rule.method === "tiered" ? (c.rule.tiers ?? []).map((t) => `${t.rate}%${t.upTo ? ` to ${money(t.upTo)}` : " above"}`).join(", ")
  : `${c.rule.rate}% · ${METHOD_LABEL[c.rule.method]}`;

/** Tones follow the active dashboard palette (primary) so the page matches the chosen colors; green stays for money. */
type Tone = "green" | "blue" | "neutral";
const TONE_TILE: Record<Tone, string> = {
  green: "bg-kpi-green/15 text-kpi-green", blue: "bg-primary/15 text-primary", neutral: "bg-muted text-muted-foreground",
};
const TONE_BAR: Record<Tone, string> = {
  green: "from-kpi-green/25", blue: "from-primary/25", neutral: "from-muted",
};

/** Money stat card: colored icon tile, accent stripe, gentle lift on hover. */
function PayKpi({ label, value, note, tone, icon: Icon }: { label: string; value: string; note?: string; tone: Tone; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className={`relative overflow-hidden rounded-xl border border-border bg-card bg-gradient-to-br ${TONE_BAR[tone]} to-transparent p-4 transition hover:-translate-y-0.5 hover:shadow-lift`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-1 font-display text-xl font-extrabold leading-snug text-ink">{value}</p>
          {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
        </div>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${TONE_TILE[tone]}`}><Icon className="h-4.5 w-4.5" /></span>
      </div>
    </div>
  );
}

/** Panel with a tinted header strip and icon so sections read at a glance. */
function PayPanel({ title, sub, tone, icon: Icon, children, action }: { title: string; sub?: string; tone: Tone; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-border bg-gradient-to-r ${TONE_BAR[tone]} to-transparent px-4 py-3`}>
        <div className="flex items-center gap-2.5">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONE_TILE[tone]}`}><Icon className="h-4 w-4" /></span>
          <div>
            <p className="font-display text-sm font-bold text-ink">{title}</p>
            {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EarningsCenter() {
  const { displayName } = useCompany();
  const { leads, events } = useCrm();
  const { list: rows, reload } = useCommissions();
  const list = rows.map((c) => ({ ...c, rep: "me" }));
  const rep = { name: displayName, rate: list.find((c) => c.rule.method === "pct_contract")?.rule.rate ?? 0 };
  const [from, setFrom] = useState("2026-01-01");
  const [to, setTo] = useState("2026-12-31");
  const [flagging, setFlagging] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [calc, setCalc] = useState("");

  const s = earningsSummary(list, "me", { from, to, leadsAssigned: leads.length, goal: 0 });
  const mine = list.filter((c) => (!c.signedOn || (c.signedOn >= from && c.signedOn <= to)));
  const info: PayInfo = {
    paid: s.paid, approved: s.approved, earned: s.earned, projected: s.projected,
    rows: mine.map((c) => ({ jobId: c.jobId, address: c.address, customer: c.customer, contract: c.contract, method: METHOD_LABEL[c.rule.method], commission: commissionTotal(c), status: c.status === "Paid" ? `Paid ${c.paidOn}` : c.status })),
  };
  const period = `${from} to ${to}`;
  const fail = (what: string) => () => toast.error(`Couldn't create the ${what}`);

  const submitDispute = async () => {
    if (!flagging || !reason.trim()) { toast.error("Add a reason first"); return; }
    const { error } = await supabase.rpc("flag_commission", { _id: flagging, _reason: reason.trim(), _notes: notes.trim() });
    if (error) { toast.error(error.message); return; }
    setFlagging(null); setReason(""); setNotes("");
    toast.success("Sent to your manager for review");
    await reload();
  };

  const openLeads = leads.filter((lead) => lead.status !== "Won" && lead.status !== "Lost").length;
  const actions = [
    openLeads > 0 && { text: `Review ${openLeads} open lead${openLeads === 1 ? "" : "s"}`, to: "/dashboard/leads" as const },
    s.projected > 0 && { text: `Review proposals linked to ${money(s.projected)} projected commission`, to: "/dashboard/proposals" as const },
  ].filter(Boolean) as { text: string; to: "/dashboard/leads" | "/dashboard/proposals" }[];

  const activityStats = [
    { label: "Accessible leads", value: leads.length },
    { label: "Open leads", value: openLeads },
    { label: "Appointments", value: events.length },
    { label: "Inspections", value: leads.filter((lead) => lead.status === "Inspection").length },
    { label: "Proposals sent", value: leads.filter((lead) => lead.status === "Proposal").length },
    { label: "Contracts", value: s.contracts },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">My Pay · Earnings & Performance</h2>
          <p className="mt-1 text-sm text-muted-foreground">{rep.name}. Only your own jobs and pay are shown.{!list.length && " No commissions are assigned to you yet — your owner assigns them in Accounting."}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">From<Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8" /></label>
          <label className="text-xs text-muted-foreground">To<Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8" /></label>
          <Button size="sm" variant="outline" onClick={() => downloadPayCsv(rep.name, period, info)}><Download className="h-4 w-4" /> CSV</Button>
          <Button size="sm" variant="outline" onClick={() => downloadPayExcel(rep.name, rep.rate, period, info).catch(fail("Excel file"))}><Download className="h-4 w-4" /> Excel</Button>
          <Button size="sm" variant="outline" onClick={() => downloadPayPdf(rep.name, rep.rate, period, info).catch(fail("PDF"))}><Download className="h-4 w-4" /> PDF</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <PayKpi label="Paid" value={money(s.paid)} note="Money sent to you" tone="green" icon={Banknote} />
        <PayKpi label="Approved" value={money(s.approved)} note="Approved, payment coming" tone="blue" icon={BadgeCheck} />
        <PayKpi label="Earned" value={money(s.earned)} note="Sold, waiting on approval" tone="neutral" icon={Hourglass} />
        <PayKpi label="Projected" value={money(s.projected)} note="Only if deals close" tone="blue" icon={TrendingUp} />
        <PayKpi label="Year to date" value={money(s.ytd)} note="Paid this year" tone="green" icon={CalendarRange} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <PayKpi label="This month" value={money(s.thisMonth)} tone="green" icon={CalendarCheck} />
        <PayKpi label="Sales generated" value={money(s.totalSales)} tone="blue" icon={DollarSign} />
        <PayKpi label="Contracts signed" value={String(s.contracts)} note={`Avg ${money(s.avgContract)}`} tone="neutral" icon={FileSignature} />
        <PayKpi label="Lead conversion" value={pct(s.conversion)} note={`${leads.length} accessible leads`} tone="blue" icon={Target} />
        <div className="relative overflow-hidden rounded-xl border border-border bg-card bg-gradient-to-br from-kpi-green/25 to-transparent p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sales goal</p>
          <p className="mt-1 font-display text-xl font-extrabold text-ink">Not tracked</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" />
          <p className="mt-1 text-xs text-muted-foreground">Set a goal on the command center; commission totals above remain actual saved records.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <PayPanel title="My next actions" sub="Tap one to jump straight to it" tone="blue" icon={ListTodo}>
          <ul className="flex flex-col gap-2 text-sm">
            {actions.length === 0 && <li className="text-sm text-muted-foreground">No open leads or projected commissions need action.</li>}
            {actions.map((a, i) => (
              <li key={a.text}>
                <Link to={a.to} className="group flex items-center gap-2.5 rounded-lg border border-border/60 px-3 py-2 transition hover:border-primary/40 hover:bg-muted/40">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[11px] font-bold text-primary">{i + 1}</span>
                  <span className="flex-1 text-ink">{a.text}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>
        </PayPanel>
        <PayPanel title="My activity" sub="What you've been doing" tone="blue" icon={Activity}>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {activityStats.map((a) => (
              <div key={a.label} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
                <p className="font-display text-lg font-extrabold text-ink">{a.value}</p>
                <p className="text-xs text-muted-foreground">{a.label}</p>
              </div>
            ))}
          </div>
        </PayPanel>
        <PayPanel title="Pay calculator" sub={`Your rate is ${rep.rate}% of the contract`} tone="green" icon={Calculator}>
          <Input type="number" aria-label="Contract amount" placeholder="Contract amount" value={calc} onChange={(e) => setCalc(e.target.value)} />
          <div className="mt-3 rounded-lg border border-kpi-green/30 bg-kpi-green/10 px-3 py-2.5">
            <p className="text-xs text-muted-foreground">You would earn</p>
            <p className="font-display text-xl font-extrabold text-kpi-green">{money(calcCommission({ contract: Number(calc) || 0, grossProfit: 0, collected: 0, rule: { method: "pct_contract", rate: rep.rate } }))}</p>
          </div>
        </PayPanel>
      </div>

      <PayPanel title="My commissions" sub="Every job, how it's figured, and where the money stands" tone="blue" icon={Banknote}>
        <Table>
          <TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Contract</TableHead><TableHead>How it's figured</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Review</TableHead></TableRow></TableHeader>
          <TableBody>
            {mine.map((c) => (
              <TableRow key={c.id} className="transition hover:bg-muted/40">
                <TableCell className="font-medium">{c.jobId}<span className="block text-xs text-muted-foreground">{c.address}</span></TableCell>
                <TableCell>{c.customer}</TableCell>
                <TableCell>{money(c.contract)}</TableCell>
                <TableCell className="text-xs">{ruleText(c)}</TableCell>
                <TableCell>{money(commissionTotal(c))}{c.adjustments.map((a) => <span key={a.at + a.note} className="block text-xs text-muted-foreground">{a.amount >= 0 ? "+" : ""}{money(a.amount)} · {a.note}</span>)}</TableCell>
                <TableCell>{c.status === "Paid" ? <Badge variant="outline">Paid {c.paidOn}</Badge> : c.status === "Approved" ? <Badge>Approved</Badge> : c.status === "Earned" ? <Badge variant="destructive">Earned</Badge> : <Badge variant="demo">Projected</Badge>}</TableCell>
                <TableCell>
                  {c.dispute ? <span className="text-xs">{c.dispute.status}{c.dispute.response ? ` — ${c.dispute.response}` : ""}</span>
                    : <Button size="sm" variant="ghost" onClick={() => setFlagging(c.id)}><Flag className="h-3.5 w-3.5" /> Flag</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {flagging && (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-sm font-semibold">Flag {list.find((c) => c.id === flagging)?.jobId} for review</p>
            <Input aria-label="Dispute reason" placeholder="Reason (e.g. wrong contract amount)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Input aria-label="Supporting notes" placeholder="Supporting notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="flex gap-2"><Button size="sm" onClick={() => void submitDispute()}>Submit</Button><Button size="sm" variant="ghost" onClick={() => setFlagging(null)}>Cancel</Button></div>
          </div>
        )}
      </PayPanel>
    </div>
  );
}

/** Manager side: approve commissions, answer disputes, record adjustments. */
export function CommissionReviews({ role }: { role: string }) {
  const { list, reload, hiddenSamples } = useCommissions();
  const { active } = useCompany();
  const [members, setMembers] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    (async () => {
      const { data: m } = await supabase.from("company_members").select("user_id").eq("company_id", active.companyId);
      const ids = (m ?? []).map((x) => x.user_id);
      const { data: p } = ids.length ? await supabase.from("profiles").select("id, display_name, email").in("id", ids) : { data: [] };
      setMembers((p ?? []).map((x) => ({ id: x.id, name: x.display_name || x.email })));
    })();
  }, [active.companyId]);
  const [resp, setResp] = useState<Record<string, string>>({});
  const [adj, setAdj] = useState<Record<string, string>>({});
  if (!canAdjustPay(role)) return null;
  const update = async (id: string, f: (c: Commission) => Commission): Promise<boolean> => {
    const c = list.find((x) => x.id === id); if (!c) return false;
    const { id: _id, repUserId: _r, ...rest } = f(c) as Row;
    const { error } = await supabase.from("commissions").update({ data: rest as unknown as NonNullable<Json>, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    await reload(); return true;
  };
  const assign = async (id: string, userId: string) => {
    const { error } = await supabase.from("commissions").update({ rep_user_id: userId || null }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Rep assigned"); await reload(); }
  };
  return (
    <PayPanel title="Commission approvals & reviews" sub="Approve pay, answer flags, link reps to their accounts" tone="blue" icon={BadgeCheck}>
      {hiddenSamples > 0 && <p className="mb-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning-ink">{hiddenSamples} exact legacy sample commission record{hiddenSamples === 1 ? " is" : "s are"} hidden from this live company. They are preserved unchanged in the database for owner review and cannot be approved or assigned here.</p>}
      {!list.length && <p className="mb-3 text-sm text-muted-foreground">No real commission records are available for this company.</p>}
      <Table>
        <TableHeader><TableRow><TableHead>Rep</TableHead><TableHead>Job</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Dispute</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
        <TableBody>
          {list.map((c) => (
            <TableRow key={c.id} className="transition hover:bg-muted/40">
              <TableCell>{c.rep}
                <select aria-label={`Account for ${c.jobId}`} className="mt-1 block h-7 rounded border border-input bg-background px-1 text-xs" value={c.repUserId ?? ""} onChange={(e) => void assign(c.id, e.target.value)}>
                  <option value="">Not linked to an account</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select></TableCell>
              <TableCell>{c.jobId}</TableCell>
              <TableCell>{money(commissionTotal(c))}</TableCell>
              <TableCell>{c.status}</TableCell>
              <TableCell className="max-w-56 text-xs">{c.dispute ? <>{c.dispute.reason} · <b>{c.dispute.status}</b>{c.dispute.status === "Open" && (
                <span className="mt-1 flex gap-1">
                  <Input className="h-7" aria-label={`Response ${c.jobId}`} placeholder="Response" value={resp[c.id] ?? ""} onChange={(e) => setResp({ ...resp, [c.id]: e.target.value })} />
                  <Input className="h-7 w-20" type="number" aria-label={`Adjustment ${c.jobId}`} placeholder="±$" value={adj[c.id] ?? ""} onChange={(e) => setAdj({ ...adj, [c.id]: e.target.value })} />
                  <Button size="sm" className="h-7" onClick={() => {
                    const amount = Number(adj[c.id]) || 0;
                    void update(c.id, (x) => ({ ...x, adjustments: amount ? [...x.adjustments, { at: TODAY, by: role, amount, note: resp[c.id] || "Dispute adjustment" }] : x.adjustments, dispute: { ...x.dispute!, response: resp[c.id] || "Reviewed", status: "Resolved" } })).then((saved) => { if (saved) toast.success("Dispute resolved"); });
                  }}>Resolve</Button>
                </span>
              )}</> : "—"}</TableCell>
              <TableCell>
                {c.status === "Earned" && <Button size="sm" variant="outline" onClick={() => update(c.id, (x) => ({ ...x, status: "Approved" }))}>Approve</Button>}
                {c.status === "Approved" && <Button size="sm" variant="outline" onClick={() => update(c.id, (x) => ({ ...x, status: "Paid", paidOn: TODAY }))}>Mark paid</Button>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PayPanel>
  );
}
