import { invoiceBalance, invoiceCredits, invoiceNet, invoicePaid } from "@/lib/accounting-ledger";
import { money, type Invoice } from "@/lib/finance-data";

export interface InvoiceDetails { lines: { description: string; qty: number; unitPrice: number; amount: number }[]; from: string; billTo: string; terms: string; footer: string }

/** Printable invoice using the saved ledger figures; no invented line items or payment status. */
export function InvoiceDocument({ invoice, company, logoUrl, today, details }: { invoice: Invoice; company: string; logoUrl?: string | undefined; today: string; details?: InvoiceDetails }) {
  const balance = invoiceBalance(invoice);
  return <article className="mx-auto max-w-3xl overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b-4 border-primary px-8 py-6">
      <div className="flex items-center gap-4">
        {logoUrl && <img src={logoUrl} alt={`${company} logo`} className="h-16 max-w-44 object-contain" />}
        <div><p className="font-display text-xl font-extrabold">{company}</p><p className="text-xs text-muted-foreground">Invoice {invoice.id}</p>{details && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{details.from}</p>}</div>
      </div>
      <div className="text-right"><h3 className="font-display text-3xl font-extrabold text-primary">INVOICE</h3><p className="mt-1 text-xs">Issued {invoice.date}</p><p className="text-xs">Due {invoice.due}</p>{details && <p className="text-xs">{details.terms}</p>}</div>
    </header>
    <div className="space-y-6 px-8 py-6 text-sm">
      <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Bill to</p><p className="mt-1 font-semibold">{invoice.client}</p>{details && <p className="text-xs text-muted-foreground">{details.billTo}</p>}</div><div className="sm:text-right"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Balance due</p><p className="font-display text-2xl font-extrabold">{money(Math.max(0, balance))}</p>{balance < 0 && <p className="text-xs">Credit due to customer: {money(-balance)}</p>}</div></div>
      {details ? <table className="w-full"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-2">Description</th><th className="py-2 pl-3 text-right">Qty</th><th className="py-2 pl-3 text-right">Unit price</th><th className="py-2 pl-3 text-right">Amount</th></tr></thead><tbody>{details.lines.map((l, i) => <tr key={i} className="border-b border-border"><td className="py-3 pr-2">{l.description}</td><td className="py-3 pl-3 text-right">{l.qty}</td><td className="py-3 pl-3 text-right">{money(l.unitPrice)}</td><td className="py-3 pl-3 text-right">{money(l.amount)}</td></tr>)}</tbody></table>
        : <table className="w-full"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead><tbody><tr className="border-b border-border"><td className="py-3">Recorded services / contract amount{invoice.jobId ? ` · Job ${invoice.jobId}` : ""}</td><td className="py-3 text-right">{money(invoice.billed)}</td></tr></tbody></table>}
      <div className="ml-auto w-full max-w-xs space-y-1"><Row label="Invoice total" value={money(invoice.billed)} />{invoiceCredits(invoice) > 0 && <Row label="Credits" value={`−${money(invoiceCredits(invoice))}`} />}<Row label="Net invoice" value={money(invoiceNet(invoice))} /><Row label="Payments less refunds" value={money(invoicePaid(invoice))} /><div className="flex justify-between border-t-2 border-primary pt-2 font-bold"><span>{balance < 0 ? "Credit due" : "Balance"}</span><span>{money(Math.abs(balance))}</span></div></div>
      {(invoice.payments?.length || invoice.credits?.length) ? <div className="grid gap-4 border-t border-border pt-4 text-xs sm:grid-cols-2"><div><p className="font-bold">Payment history</p>{invoice.payments?.length ? invoice.payments.map((p) => <p key={p.id}>{p.date}: {p.amount < 0 ? "Refund" : "Payment"} {money(Math.abs(p.amount))}{p.note ? ` — ${p.note}` : ""}</p>) : <p className="text-muted-foreground">No dated payments recorded.</p>}</div><div><p className="font-bold">Credits</p>{invoice.credits?.length ? invoice.credits.map((c) => <p key={c.id}>{c.date}: {money(c.amount)} — {c.reason}</p>) : <p className="text-muted-foreground">No credits recorded.</p>}</div></div> : null}
      <footer className="border-t border-border pt-4 text-xs text-muted-foreground">{details ? details.footer : <>Please reference invoice {invoice.id}. This document reflects the saved StormBuddy ledger as of {today}; it does not process a payment.</>}</footer>
    </div>
  </article>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><span className="text-muted-foreground">{label}</span><span>{value}</span></div>;
}
