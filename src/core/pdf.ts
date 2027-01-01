import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ImportError, type ParsedBook } from './model';
import { buildPdfContent, toLines, type Line, type PdfItem } from './pdf-text';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Takes a copy: PDF.js hands the bytes to its worker, which empties the array. */
export function openPdf(data: Uint8Array) {
  const base = new URL('./pdfjs/', document.baseURI).href;
  return pdfjs.getDocument({
    data: data.slice(), cMapUrl: `${base}cmaps/`, cMapPacked: true,
    standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/`, iccUrl: `${base}iccs/`,
  });
}

async function outline(doc: PDFDocumentProxy) {
  const out: { title: string; depth: number; page: number }[] = [];
  type Node = { title: string; dest: string | unknown[] | null; items: Node[] };
  const walk = async (nodes: Node[], depth: number) => {
    for (const n of nodes) {
      try {
        const dest = typeof n.dest === 'string' ? await doc.getDestination(n.dest) : n.dest;
        const ref = dest?.[0];
        const page = typeof ref === 'number' ? ref : ref ? await doc.getPageIndex(ref as Parameters<typeof doc.getPageIndex>[0]) : -1;
        if (page >= 0 && n.title.trim()) out.push({ title: n.title, depth, page });
      } catch { /* A broken bookmark is not worth failing the import for. */ }
      await walk(n.items ?? [], depth + 1);
    }
  };
  await walk(((await doc.getOutline()) ?? []) as Node[], 0);
  return out;
}

export async function parsePdf(data: Uint8Array, fileName: string, progress?: (done: number, total: number) => void): Promise<ParsedBook> {
  const task = openPdf(data);
  try {
    let doc: PDFDocumentProxy;
    try { doc = await task.promise; } catch (e) {
      if ((e as Error).name === 'PasswordException') throw new ImportError('This PDF is locked with a password. Save an unlocked copy and add that.');
      throw new ImportError('This PDF file is damaged and cannot be opened.');
    }
    const pages: Line[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const text = await page.getTextContent();
      pages.push(toLines(text.items.filter((x) => 'str' in x) as PdfItem[]));
      page.cleanup();
      progress?.(i, doc.numPages);
    }
    const content = buildPdfContent(pages, await outline(doc));

    const first = await doc.getPage(1);
    const size = first.getViewport({ scale: 1 });
    const viewport = first.getViewport({ scale: 480 / size.width });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await first.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));

    const info = (await doc.getMetadata().catch(() => null))?.info as { Title?: string; Author?: string } | undefined;
    const title = info?.Title?.trim();
    // Many PDFs carry a leftover file name as their title.
    const usable = title && !/\.(docx?|pdf|indd|qxd|tex|dvi|rtf)$|^microsoft word|^untitled/i.test(title);
    return {
      title: usable ? title : fileName.replace(/\.pdf$/i, '').replace(/_+/g, ' '),
      author: info?.Author?.trim() ?? '',
      content, assets: [],
      cover: blob ? { name: 'cover.jpg', data: new Uint8Array(await blob.arrayBuffer()) } : undefined,
    };
  } finally {
    void task.destroy();
  }
}
