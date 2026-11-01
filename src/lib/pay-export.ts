import { commissionFor, money, type RepDeal } from "@/lib/finance-data";

type PayInfo = { deals: RepDeal[]; paid: number; owed: number; pending: number };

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

const statusText = (d: RepDeal) => (d.status === "Paid" ? `Paid ${d.paidOn ?? ""}`.trim() : d.status === "Owed" ? "Owed" : "Not sold yet");
const fileBase = (name: string, period: string) => `pay-${name}-${period}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export async function downloadPayExcel(name: string, rate: number, period: string, pay: PayInfo) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const b = (value: string) => ({ value, fontWeight: "bold" as const });
  const cur = (value: number) => ({ value, type: Number, format: "$#,##0.00" });
  const data = [
    [b(`Pay statement — ${name}`)],
    [{ value: `Period: ${period} · ${rate}% commission` }],
    [],
    [b("Paid to you"), cur(pay.paid)],
    [b("Owed to you"), cur(pay.owed)],
    [b("Pending"), cur(pay.pending)],
    [],
    ["Job", "Address", "Customer", "Contract", "My commission", "Status"].map(b),
    ...pay.deals.map((d) => [
      { value: d.jobId }, { value: d.address }, { value: d.customer },
      cur(d.contract), cur(commissionFor(d.contract, rate)), { value: statusText(d) },
    ]),
  ];
  const blob = await writeXlsxFile(data as never, { columns: [{ width: 14 }, { width: 30 }, { width: 22 }, { width: 14 }, { width: 16 }, { width: 18 }] } as never) as unknown as Blob;
  save(blob, `${fileBase(name, period)}.xlsx`);
}

export async function downloadPayPdf(name: string, rate: number, period: string, pay: PayInfo) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text("StormBuddy — Pay statement", 14, 20);
  doc.setFontSize(11);
  doc.text(`${name} · ${rate}% commission · ${period}`, 14, 28);
  doc.text(`Paid to you: ${money(pay.paid)}    Owed to you: ${money(pay.owed)}    Pending: ${money(pay.pending)}`, 14, 38);
  autoTable(doc, {
    startY: 46,
    head: [["Job", "Address", "Customer", "Contract", "My commission", "Status"]],
    body: pay.deals.map((d) => [d.jobId, d.address, d.customer, money(d.contract), money(commissionFor(d.contract, rate)), statusText(d)]),
    styles: { fontSize: 9 },
  });
  save(doc.output("blob"), `${fileBase(name, period)}.pdf`);
}
