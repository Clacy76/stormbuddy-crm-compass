import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, Flag } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CURRENT_REP, money, people } from "@/lib/finance-data";
import {
  calcCommission, canAdjustPay, commissionSeed, commissionTotal, earningsSummary, METHOD_LABEL, REP_GOAL, REP_LEADS_ASSIGNED, repActivity, TODAY,
  type Commission,
} from "@/lib/phase2";
import { downloadPayCsv, downloadPayExcel, downloadPayPdf, type PayInfo } from "@/lib/pay-export";
import { Kpi, Panel, pct, useStored } from "@/components/app/P2";

export const useCommissions = () => useStored<Commission[]>("sb-commissions", commissionSeed);

const ruleText = (c: Commission) =>
  c.rule.method === "fixed" ? `${money(c.rule.fixed ?? 0)} flat`
  : c.rule.method === "tiered" ? (c.rule.tiers ?? []).map((t) => `${t.rate}%${t.upTo ? ` to ${money(t.upTo)}` : " above"}`).join(", ")
  : `${c.rule.rate}% · ${METHOD_LABEL[c.rule.method]}`;

export function EarningsCenter() {
  const rep = people.find((p) => p.name === CURRENT_REP)!;
  const [list, setList] = useCommissions();
  const [from, setFrom] = useState("2026-01-01");
  const [to, setTo] = useState("2026-12-31");
  const [flagging, setFlagging] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [calc, setCalc] = useState("");

  const s = earningsSummary(list, rep.name, { from, to, leadsAssigned: REP_LEADS_ASSIGNED, goal: REP_GOAL });
  const mine = list.filter((c) => c.rep === rep.name && (!c.signedOn || (c.signedOn >= from && c.signedOn <= to)));
  const info: PayInfo = {
    paid: s.paid, approved: s.approved, earned: s.earned, projected: s.projected,
    rows: mine.map((c) => ({ jobId: c.jobId, address: c.address, customer: c.customer, contract: c.contract, method: METHOD_LABEL[c.rule.method], commission: commissionTotal(c), status: c.status === "Paid" ? `Paid ${c.paidOn}` : c.status })),
  };
  const period = `${from} to ${to}`;
  const fail = (what: string) => () => toast.error(`Couldn't create the ${what}`);

  const submitDispute = () => {
    if (!flagging || !reason.trim()) { toast.error("Add a reason first"); return; }
    setList((l) => l.map((c) => (c.id === flagging ? { ...c, dispute: { reason: reason.trim(), notes: notes.trim(), submitted: TODAY, status: "Open" } } : c)));
    setFlagging(null); setReason(""); setNotes("");
    toast.success("Sent to your manager for review");
  };

  const actions = [
    repActivity.followUpsDue && { text: `Call ${repActivity.followUpsDue} leads due for follow-up`, to: "/dashboard/leads" as const },
    { text: "Get Oakmont HOA's proposal signed — " + money(s.projected) + " commission waiting", to: "/dashboard/proposals" as const },
    { text: "Knock doors in the Plano wind campaign", to: "/dashboard/campaigns" as const },
  ].filter(Boolean) as { text: string; to: "/dashboard/leads" | "/dashboard/proposals" | "/dashboard/campaigns" }[];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">My Pay · Earnings & Performance</h2>
          <p className="mt-1 text-sm text-muted-foreground">{rep.name}. Only your own jobs and pay are shown. Sample data.</p>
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
        <Kpi label="Paid" value={money(s.paid)} note="Money sent to you" />
        <Kpi label="Approved" value={money(s.approved)} note="Approved, payment coming" />
        <Kpi label="Earned" value={money(s.earned)} note="Sold, waiting on approval" />
        <Kpi label="Projected" value={money(s.projected)} note="Only if deals close" />
        <Kpi label="Year to date" value={money(s.ytd)} note="Paid this year" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="This month" value={money(s.thisMonth)} />
        <Kpi label="Sales generated" value={money(s.totalSales)} />
        <Kpi label="Contracts signed" value={String(s.contracts)} note={`Avg ${money(s.avgContract)}`} />
        <Kpi label="Lead conversion" value={pct(s.conversion)} note={`${REP_LEADS_ASSIGNED} leads assigned`} />
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sales goal</p>
          <p className="mt-1 font-display text-xl font-extrabold text-ink">{s.goalProgress.toFixed(0)}%</p>
          <div className="mt-2 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${s.goalProgress}%` }} /></div>
          <p className="text-xs text-muted-foreground">of {money(REP_GOAL)}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="My next actions">
          <ul className="flex flex-col gap-2 text-sm">{actions.map((a) => <li key={a.text}><Link to={a.to} className="text-ink-primary underline-offset-2 hover:underline">{a.text}</Link></li>)}</ul>
        </Panel>
        <Panel title="My activity">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <span>Assigned leads: <b>{REP_LEADS_ASSIGNED}</b></span><span>Follow-ups due: <b>{repActivity.followUpsDue}</b></span>
            <span>Appointments: <b>{repActivity.appointments}</b></span><span>Inspections: <b>{repActivity.inspections}</b></span>
            <span>Proposals sent: <b>{repActivity.proposalsSent}</b></span><span>Contracts: <b>{s.contracts}</b></span>
          </div>
        </Panel>
        <Panel title="Pay calculator">
          <Input type="number" aria-label="Contract amount" placeholder="Contract amount" value={calc} onChange={(e) => setCalc(e.target.value)} />
          <p className="mt-2 text-sm">At {rep.rate}% you earn <b>{money(calcCommission({ contract: Number(calc) || 0, grossProfit: 0, collected: 0, rule: { method: "pct_contract", rate: rep.rate } }))}</b></p>
        </Panel>
      </div>

      <Panel title="My commissions">
        <Table>
          <TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Contract</TableHead><TableHead>How it's figured</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Review</TableHead></TableRow></TableHeader>
          <TableBody>
            {mine.map((c) => (
              <TableRow key={c.id}>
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
          <div className="mt-3 flex flex-col gap-2 rounded-md border border-border p-3">
            <p className="text-sm font-semibold">Flag {list.find((c) => c.id === flagging)?.jobId} for review</p>
            <Input aria-label="Dispute reason" placeholder="Reason (e.g. wrong contract amount)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Input aria-label="Supporting notes" placeholder="Supporting notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="flex gap-2"><Button size="sm" onClick={submitDispute}>Submit</Button><Button size="sm" variant="ghost" onClick={() => setFlagging(null)}>Cancel</Button></div>
          </div>
        )}
      </Panel>
    </div>
  );
}

/** Manager side: approve commissions, answer disputes, record adjustments. */
export function CommissionReviews({ role }: { role: string }) {
  const [list, setList] = useCommissions();
  const [resp, setResp] = useState<Record<string, string>>({});
  const [adj, setAdj] = useState<Record<string, string>>({});
  if (!canAdjustPay(role)) return null;
  const update = (id: string, f: (c: Commission) => Commission) => setList((l) => l.map((c) => (c.id === id ? f(c) : c)));
  return (
    <Panel title="Commission approvals & reviews">
      <Table>
        <TableHeader><TableRow><TableHead>Rep</TableHead><TableHead>Job</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Dispute</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
        <TableBody>
          {list.map((c) => (
            <TableRow key={c.id}>
              <TableCell>{c.rep}</TableCell>
              <TableCell>{c.jobId}</TableCell>
              <TableCell>{money(commissionTotal(c))}</TableCell>
              <TableCell>{c.status}</TableCell>
              <TableCell className="max-w-56 text-xs">{c.dispute ? <>{c.dispute.reason} · <b>{c.dispute.status}</b>{c.dispute.status === "Open" && (
                <span className="mt-1 flex gap-1">
                  <Input className="h-7" aria-label={`Response ${c.jobId}`} placeholder="Response" value={resp[c.id] ?? ""} onChange={(e) => setResp({ ...resp, [c.id]: e.target.value })} />
                  <Input className="h-7 w-20" type="number" aria-label={`Adjustment ${c.jobId}`} placeholder="±$" value={adj[c.id] ?? ""} onChange={(e) => setAdj({ ...adj, [c.id]: e.target.value })} />
                  <Button size="sm" className="h-7" onClick={() => {
                    const amount = Number(adj[c.id]) || 0;
                    update(c.id, (x) => ({ ...x, adjustments: amount ? [...x.adjustments, { at: TODAY, by: role, amount, note: resp[c.id] || "Dispute adjustment" }] : x.adjustments, dispute: { ...x.dispute!, response: resp[c.id] || "Reviewed", status: "Resolved" } }));
                    toast.success("Dispute resolved");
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
    </Panel>
  );
}
