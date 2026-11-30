import { parseTicket } from './parser';
import type { ParserPack } from './parser-packs';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export async function readTicketText(pdf: PDFDocumentProxy) {
  if (pdf.numPages > 20) throw Error('Limit documents to 20 pages');
  let text = '';
  let columns = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i),
      content = await page.getTextContent();
    let previousY: number | undefined;
    let previousRight: number | undefined;
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const x = item.transform[4],
        y = item.transform[5];
      if (previousY !== undefined && Math.abs(y - previousY) > 3) {
        text += '\n';
        columns += '\n';
        previousRight = undefined;
      }
      const breakAfter = item.hasEOL ? '\n' : ' ';
      text += item.str + breakAfter;
      // Separate distant columns while keeping spaces inside a PDF cell.
      if (item.str.trim() && previousRight !== undefined && x - previousRight >= 9) columns += '\t';
      columns += item.str + breakAfter;
      if (item.str.trim()) previousRight = x + item.width;
      if (item.hasEOL) previousRight = undefined;
      previousY = y;
    }
    text += '\n';
    columns += '\n';
    if (Math.max(text.length, columns.length) > 200000) throw Error('PDF contains too much text');
  }
  return { text, columns };
}

export async function extractPdf(file: File, packs: ParserPack[] = []) {
  if (file.size > MAX_PDF_BYTES) throw Error('PDF must be 4 MB or smaller');
  if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf'))
    throw Error('Choose a PDF file');
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-')
    throw Error('This file is not a valid PDF');
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data, stopAtErrors: true, useSystemFonts: true });
  const timeout = setTimeout(() => void task.destroy(), 20000);
  try {
    const { text, columns } = await readTicketText(await task.promise);
    return parseTicket(text, packs, columns);
  } finally {
    clearTimeout(timeout);
    await task.destroy();
  }
}
