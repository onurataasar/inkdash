import type { PDFDocumentProxy } from 'pdfjs-dist';

/** The page number a PDF link or bookmark leads to, from 0, or -1. */
export async function pageOfDest(doc: PDFDocumentProxy, dest: unknown): Promise<number> {
  try {
    const d = typeof dest === 'string' ? await doc.getDestination(dest) : (dest as unknown[] | null);
    const ref = d?.[0];
    return typeof ref === 'number' ? ref : ref ? await doc.getPageIndex(ref as Parameters<typeof doc.getPageIndex>[0]) : -1;
  } catch { return -1; }
}
