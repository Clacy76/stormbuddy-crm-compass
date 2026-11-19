// Reads the first worksheet of .xls (legacy BIFF) or .xlsx into a text grid for the lead importer.
// Dates become YYYY-MM-DD; other cells keep Excel's displayed text so ZIPs/IDs aren't reformatted.
import * as XLSX from "xlsx";

export function readWorkbookGrid(data: ArrayBuffer | Uint8Array): { rows: string[][]; sheet: string; error?: string } {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(data, { type: "array", cellDates: true }); } catch { return { rows: [], sheet: "", error: "This file couldn't be read as an Excel workbook." }; }
  const sheet = wb.SheetNames[0];
  const ws = sheet ? wb.Sheets[sheet] : undefined;
  if (!sheet || !ws || !ws["!ref"]) return { rows: [], sheet: sheet ?? "", error: "The first worksheet is empty." };
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const rows: string[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
      if (!cell || cell.v == null) { row.push(""); continue; }
      if (cell.v instanceof Date) { const d = cell.v; row.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); continue; }
      row.push(String(cell.w ?? cell.v).trim());
    }
    rows.push(row);
  }
  // Keep blank rows above the header so row numbers match Excel; trim trailing blanks only.
  while (rows.length && rows[rows.length - 1]!.every((v) => v === "")) rows.pop();
  return { rows, sheet };
}
