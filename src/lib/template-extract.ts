/** Browser-only: pulls plain text out of an uploaded Word, PDF or text file so it can be used as a template. */
export async function extractTemplateText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt") || name.endsWith(".md")) return file.text();
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value.trim();
  }
  if (name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      let line = ""; const out: string[] = [];
      for (const it of c.items as { str?: string; hasEOL?: boolean }[]) { line += it.str ?? ""; if (it.hasEOL) { out.push(line); line = ""; } }
      if (line) out.push(line);
      pages.push(out.join("\n"));
    }
    return pages.join("\n\n").trim();
  }
  throw new Error("Use a Word (.docx), PDF or text file.");
}
