/**
 * Local file intake: everything is parsed in the browser; no file is uploaded.
 *
 * - Text (.txt, .md): read as UTF-8.
 * - Images (PNG/JPEG): scaled to at most MAX_IMAGE_EDGE px on the longest side (phone photos are often
 *   4000×3000), then handed to the pixel burn-in flow.
 * - PDF: text-based PDFs are extracted page by page with pdf.js; a PDF with almost no text layer is
 *   treated as a scan and its first page is rendered to an image for pixel redaction.
 * - DOCX: raw text extracted with mammoth.
 */
import { MAX_IMAGE_EDGE, scaleToFit } from '../core/canvasRedactor';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PDF_PAGES = 30;
/** Maximum pages rasterized for a scanned PDF (VB-118). */
export const MAX_SCANNED_PDF_PAGES = 5;
/** Below this many characters per page, a PDF is treated as a scan. */
export const SCANNED_PDF_CHARS_PER_PAGE = 25;

export type IntakeKind = 'text' | 'image' | 'pdf' | 'docx' | 'unsupported';
export type IntakeErrorCode = 'too_large' | 'unsupported' | 'unreadable' | 'empty';

export class IntakeError extends Error {
  constructor(public readonly code: IntakeErrorCode, message: string) {
    super(message);
    this.name = 'IntakeError';
  }
}

export interface IntakeResult {
  title: string;
  text: string;
  imageDataUrl?: string;
  /** Additional rasterized pages for multi-page scanned PDFs (VB-118). */
  pageImages?: string[];
  kind: IntakeKind;
  /** Facts about what was done, for the UI (e.g. pages read, image scaled). */
  pages?: number;
  /** Total page count of the source PDF before any cap (VB-118). */
  totalPages?: number;
  /** Number of pages actually processed (text or rasterized) (VB-118). */
  processedPages?: number;
  /** True when the PDF exceeded MAX_PDF_PAGES or MAX_SCANNED_PDF_PAGES (VB-118). */
  truncatedPages?: boolean;
  /** Detected character encoding for text files (VB-174). */
  encoding?: string;
  scaledFrom?: { width: number; height: number };
  scannedPdf?: boolean;
}

/**
 * Decodes raw bytes from a text file using BOM detection or fatal fallback chain:
 * UTF-8 -> Big5 -> GBK -> Shift-JIS -> non-fatal UTF-8 (VB-174).
 */
export function decodeTextBytes(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8-bom' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' };
  }
  for (const encoding of ['utf-8', 'big5', 'gbk', 'shift-jis'] as const) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      return { text, encoding };
    } catch {
      // Try next encoding in fallback chain.
    }
  }
  return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8-lossy' };
}

/** Formats a concise notice when a PDF was only partially processed (VB-118). */
export function formatPdfPageNotice(result: Pick<IntakeResult, 'kind' | 'scannedPdf' | 'processedPages' | 'totalPages' | 'truncatedPages'>): string | undefined {
  if (result.kind !== 'pdf' || !result.totalPages || !result.processedPages) return undefined;
  if (result.scannedPdf && result.processedPages < result.totalPages) {
    return `Processed ${result.processedPages} of ${result.totalPages} scanned pages (limit ${MAX_SCANNED_PDF_PAGES}).`;
  }
  if (result.truncatedPages || result.processedPages < result.totalPages) {
    return `Read ${result.processedPages} of ${result.totalPages} pages (limit ${MAX_PDF_PAGES}).`;
  }
  return undefined;
}

export const ACCEPTED_FILE_TYPES =
  '.txt,.md,.pdf,.docx,image/png,image/jpeg,application/pdf,'
  + 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function classifyFile(name: string, type: string): IntakeKind {
  const lower = name.toLowerCase();
  if (type === 'image/png' || type === 'image/jpeg' || /\.(png|jpe?g)$/.test(lower)) return 'image';
  if (type === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx') || type.includes('wordprocessingml')) return 'docx';
  if (type.startsWith('text/') || /\.(txt|md)$/.test(lower)) return 'text';
  return 'unsupported';
}

/** True when a PDF's extracted text is too thin to be a real text layer. */
export function looksScanned(text: string, pages: number): boolean {
  return text.replace(/\s+/g, '').length < Math.max(1, pages) * SCANNED_PDF_CHARS_PER_PAGE;
}

function canvasToPng(canvas: HTMLCanvasElement): string {
  const png = canvas.toDataURL('image/png');
  if (!png.startsWith('data:image/png;')) throw new IntakeError('unreadable', 'Could not export the image.');
  return png;
}

async function readImage(file: File): Promise<Pick<IntakeResult, 'imageDataUrl' | 'scaledFrom'>> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new IntakeError('unreadable', 'This image could not be decoded.');
  }
  const size = scaleToFit(bitmap.width, bitmap.height, MAX_IMAGE_EDGE);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new IntakeError('unreadable', 'Canvas is unavailable in this browser.');
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  const scaled = size.width !== bitmap.width;
  const result = {
    imageDataUrl: canvasToPng(canvas),
    scaledFrom: scaled ? { width: bitmap.width, height: bitmap.height } : undefined,
  };
  bitmap.close();
  return result;
}

async function readPdf(file: File): Promise<Pick<IntakeResult, 'text' | 'imageDataUrl' | 'pageImages' | 'pages' | 'totalPages' | 'processedPages' | 'truncatedPages' | 'scannedPdf'>> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch {
    throw new IntakeError('unreadable', 'This PDF could not be opened (it may be encrypted or damaged).');
  }
  try {
    const totalPages = doc.numPages;
    const pages = Math.min(totalPages, MAX_PDF_PAGES);
    const parts: string[] = [];
    for (let n = 1; n <= pages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const line = content.items
        .map(item => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ''}` : ''))
        .join('');
      parts.push(line.trim());
    }
    const text = parts.filter(Boolean).join('\n\n');
    if (!looksScanned(text, pages)) {
      return {
        text,
        pages,
        totalPages,
        processedPages: pages,
        truncatedPages: totalPages > MAX_PDF_PAGES,
        scannedPdf: false,
      };
    }

    // Scan: render up to MAX_SCANNED_PDF_PAGES pages to images for pixel redaction (VB-118).
    const scanPages = Math.min(totalPages, MAX_SCANNED_PDF_PAGES);
    const pageImages: string[] = [];
    for (let n = 1; n <= scanPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const { width, height } = scaleToFit(base.width * 3, base.height * 3, MAX_IMAGE_EDGE);
      const viewport = page.getViewport({ scale: width / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new IntakeError('unreadable', 'Canvas is unavailable in this browser.');
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      pageImages.push(canvasToPng(canvas));
    }
    return {
      text,
      pages: scanPages,
      totalPages,
      processedPages: scanPages,
      truncatedPages: totalPages > scanPages,
      scannedPdf: true,
      imageDataUrl: pageImages[0],
      pageImages,
    };
  } finally {
    void doc.loadingTask.destroy();
  }
}

async function readDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  try {
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value.trim();
  } catch {
    throw new IntakeError('unreadable', 'This Word file could not be read.');
  }
}

export async function readIntakeFile(file: File): Promise<IntakeResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new IntakeError('too_large', `Files up to ${MAX_FILE_BYTES / 1024 / 1024} MB are supported.`);
  }
  const kind = classifyFile(file.name, file.type);
  switch (kind) {
    case 'image':
      return { title: file.name, text: '', kind, ...(await readImage(file)) };
    case 'pdf': {
      const pdf = await readPdf(file);
      if (!pdf.text && !pdf.imageDataUrl) throw new IntakeError('empty', 'No text or pages found in this PDF.');
      return { title: file.name, kind, ...pdf };
    }
    case 'docx': {
      const text = await readDocx(file);
      if (!text) throw new IntakeError('empty', 'No text found in this Word file.');
      return { title: file.name, text, kind };
    }
    case 'text': {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const { text, encoding } = decodeTextBytes(rawBytes);
      if (!text.trim()) throw new IntakeError('empty', 'This file is empty.');
      return { title: file.name, text, kind, encoding };
    }
    default:
      throw new IntakeError('unsupported', 'Supported files: PDF, Word (.docx), text, PNG and JPEG.');
  }
}
