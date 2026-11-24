import { estimateToPlainText, normalizeEstimateDetails, type EstimateDetails } from "./estimate-builder";
import { toPlainText, type ProposalDetails } from "./proposal-builder";
import { normalizeLedger } from "./stormy-finance";
import { invoiceBalance, invoiceCredits, invoicePaid } from "./accounting-ledger";
import { money } from "./finance-data";
import type { SupabaseClient } from "@supabase/supabase-js";
import { proposalContentHash } from "./proposal-delivery";

export type BusinessDocumentRef = { kind: "proposal" | "estimate" | "invoice" | "document"; id: string };
type Context = { supabase: SupabaseClient; userId: string };

export async function authorizeBusinessMail(ctx: Context, companyId: string, ref?: BusinessDocumentRef, leadId?: string | null) {
  if (ref && (!["proposal", "estimate", "invoice", "document"].includes(ref.kind) || !ref.id || ref.id.length > 150)) throw new Error("Choose a saved business document.");
  const { data: member, error } = await ctx.supabase.rpc("is_member", { _company: companyId });
  if (error || !member) throw new Error("You are not a member of this company.");
  const area = ref?.kind === "invoice" ? "accounting" : ref || !leadId ? "proposals" : "leads";
  const { data: permitted } = await ctx.supabase.rpc("has_perm", { _company: companyId, _area: area, _action: "edit" });
  if (!permitted) throw new Error("You do not have permission to send this business document.");
  if (leadId) {
    const { data: lead, error: leadError } = await ctx.supabase.from("crm_records").select("rec_id").eq("company_id", companyId).eq("kind", "leads").eq("rec_id", leadId).maybeSingle();
    if (leadError || !lead) throw new Error("This lead is not available in your company and record access.");
  }
  if (ref) await readBusinessDocument(ctx, companyId, ref);
}

export async function readBusinessDocument(ctx: Context, companyId: string, ref: BusinessDocumentRef) {
  if (ref.kind === "invoice") {
    const { data: row, error } = await ctx.supabase.from("company_records").select("data").eq("company_id", companyId).eq("kind", "books").maybeSingle();
    if (error || !row) throw new Error("Saved company books are not available.");
    const invoice = normalizeLedger(row.data).invoices.find((i) => i.id === ref.id);
    if (!invoice) throw new Error("This invoice is not in the saved company books. Wait for changes to save first.");
    return { title: `Invoice ${invoice.id}`, customer: invoice.client, email: "", text: [`Issued ${invoice.date} · Due ${invoice.due}`, `Recorded services${invoice.jobId ? ` · Job ${invoice.jobId}` : ""}`, `Billed ${money(invoice.billed)}`, `Credits ${money(invoiceCredits(invoice))}`, `Payments less refunds ${money(invoicePaid(invoice))}`, `Balance ${money(invoiceBalance(invoice))}`, ...(invoice.payments ?? []).map((p) => `${p.date}: ${p.amount < 0 ? "Refund" : "Payment"} ${money(Math.abs(p.amount))} ${p.note ?? ""}`), ...(invoice.credits ?? []).map((c) => `${c.date}: Credit ${money(c.amount)} ${c.reason}`), "Saved ledger figures only; this email does not collect payment."].join("\n"), signature: null as { kind: string; data: string } | null };
  }
  const table = ref.kind === "document" ? "documents" : ref.kind === "proposal" ? "proposals" : "estimates";
  const { data: row, error } = await ctx.supabase.from(table).select("*").eq("company_id", companyId).eq("id", ref.id).maybeSingle();
  if (error || !row) throw new Error("This saved document is not available in the selected company and your record access.");
  if (ref.kind === "estimate") {
    return { title: `${row.status === "completed" ? "Reviewed estimate" : "DRAFT ESTIMATE"} · ${row.title}`, customer: "", email: "", text: estimateToPlainText(normalizeEstimateDetails(row.details as EstimateDetails), money), signature: null };
  }
  if (ref.kind === "proposal") return { title: row.details?.title ?? row.summary ?? "Proposal", customer: row.customer, email: "", text: row.details ? toPlainText(row.details as ProposalDetails, money) : row.body ?? "", signature: null };
  return { title: `${row.title} · ${row.status}`, customer: row.signer_name, email: row.signer_email, text: `${row.body}\n\n${row.status === "signed" ? `Signed by ${row.signer_name} on ${row.signed_at}` : "Document copy only — emailing this PDF does not request or create a signature."}`, signature: row.status === "signed" && row.signature_data ? { kind: row.signature_kind, data: row.signature_data } : null };
}

export async function makeBusinessPdf(company: string, document: Awaited<ReturnType<typeof readBusinessDocument>>) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  // Identical saved content yields identical PDF bytes, so reopening review
  // cannot evade duplicate-send protection via random PDF IDs or timestamps.
  pdf.setFileId((await proposalContentHash({ company, document })).slice(0, 32));
  pdf.setCreationDate(new Date("2000-01-01T00:00:00Z"));
  let y = 18;
  const lines = [company, document.title, document.customer, "", document.text];
  for (const block of lines) for (const line of pdf.splitTextToSize(String(block ?? ""), 180) as string[]) {
    if (y > 275) { pdf.addPage(); y = 18; }
    pdf.setFontSize(10); pdf.text(line, 14, y); y += 5;
  }
  if (document.signature) {
    if (y > 235) { pdf.addPage(); y = 18; }
    if (document.signature.kind === "drawn") pdf.addImage(document.signature.data, "PNG", 14, y, 80, 24);
    else pdf.text(document.signature.data, 14, y);
  }
  const base64 = pdf.output("datauristring").split(",")[1];
  if (!base64) throw new Error("Could not prepare the saved PDF.");
  return { name: `${document.title.replace(/[^\w -]+/g, "-").slice(0, 100)}.pdf`, type: "application/pdf", base64 };
}