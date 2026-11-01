import { money } from "@/lib/finance-data";

export interface PayRow { jobId: string; address: string; customer: string; contract: number; method: string; commission: number; status: string }
export interface PayInfo { rows: PayRow[]; paid: number; approved: number; earned: number; projected: number }

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const fileBase = (name: string, period: string) => `pay-${name}-${period}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const HEAD = ["Job", "Address", "Customer", "Contract", "Method", "Commission", "Status"];
const summary = (p: PayInfo) => [["Paid", p.paid], ["Approved", p.approved], ["Earned (not approved)", p.earned], ["Projected", p.projected]] as const;

export function downloadPayCsv(name: string, period: string, pay: PayInfo) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [HEAD.map(esc).join(","), ...pay.rows.map((r) => [r.jobId, r.address, r.customer, r.contract, r.method, r.commission, r.status].map(esc).join(","))];
  save(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }), `${fileBase(name, period)}.csv`);
}

export async function downloadPayExcel(name: string, rate: number, period: string, pay: PayInfo) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const b = (value: string) => ({ value, fontWeight: "bold" as const });
  const cur = (value: number) => ({ value, type: Number, format: "$#,##0.00" });
  const data = [
    [b(`Pay statement — ${name}`)],
    [{ value: `Period: ${period} · base rate ${rate}%` }],
    [],
    ...summary(pay).map(([l, v]) => [b(l), cur(v)]),
    [],
    HEAD.map(b),
    ...pay.rows.map((r) => [{ value: r.jobId }, { value: r.address }, { value: r.customer }, cur(r.contract), { value: r.method }, cur(r.commission), { value: r.status }]),
  ];
  const blob = await writeXlsxFile(data as never, { columns: [{ width: 12 }, { width: 30 }, { width: 20 }, { width: 14 }, { width: 18 }, { width: 14 }, { width: 18 }] } as never).toBlob();
  save(blob, `${fileBase(name, period)}.xlsx`);
}

export async function downloadPayPdf(name: string, rate: number, period: string, pay: PayInfo) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text("StormBuddy - Earnings statement", 14, 20);
  doc.setFontSize(11);
  doc.text(`${name} · base rate ${rate}% · ${period}`, 14, 28);
  doc.text(summary(pay).map(([l, v]) => `${l}: ${money(v)}`).join("   "), 14, 38);
  autoTable(doc, { startY: 46, head: [HEAD], body: pay.rows.map((r) => [r.jobId, r.address, r.customer, money(r.contract), r.method, money(r.commission), r.status]), styles: { fontSize: 8 } });
  save(doc.output("blob"), `${fileBase(name, period)}.pdf`);
}
