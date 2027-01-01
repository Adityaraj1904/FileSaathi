// Lazy-load heavy PDF & ZIP libraries so the homepage remains lightweight.
import type { PDFFont } from 'pdf-lib';

let pdfJsWorkerInitialized = false;

async function getPdfLib() {
  return await import('pdf-lib');
}

async function getPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfJsWorkerInitialized) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).href;
    pdfJsWorkerInitialized = true;
  }
  return pdfjs;
}

async function getJSZip() {
  const mod = await import('jszip');
  return mod.default;
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export async function getPdfPageCount(file: File): Promise<number> {
  const { PDFDocument } = await getPdfLib();
  const bytes = await readFileBytes(file);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  return doc.getPageCount();
}

export interface PdfMetadataInfo {
  pageCount: number;
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modificationDate: string;
  pages: Array<{ index: number; widthPt: number; heightPt: number; rotation: number }>;
}

export async function inspectPdfMetadata(file: File): Promise<PdfMetadataInfo> {
  const { PDFDocument } = await getPdfLib();
  const bytes = await readFileBytes(file);
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages().map((p, i) => {
    const size = p.getSize();
    return {
      index: i + 1,
      widthPt: Math.round(size.width * 10) / 10,
      heightPt: Math.round(size.height * 10) / 10,
      rotation: p.getRotation().angle,
    };
  });

  const formatDate = (d?: Date) => (d ? d.toLocaleString() : 'Not specified');

  return {
    pageCount: doc.getPageCount(),
    title: doc.getTitle() || 'Not specified',
    author: doc.getAuthor() || 'Not specified',
    subject: doc.getSubject() || 'Not specified',
    keywords: doc.getKeywords() || 'Not specified',
    creator: doc.getCreator() || 'Not specified',
    producer: doc.getProducer() || 'Not specified',
    creationDate: formatDate(doc.getCreationDate()),
    modificationDate: formatDate(doc.getModificationDate()),
    pages,
  };
}

export async function mergePdfs(
  files: File[],
  onProgress?: (pct: number, label: string) => void
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    onProgress?.(Math.round(((i + 0.5) / files.length) * 100), `Reading ${files[i].name}…`);
    const bytes = await readFileBytes(files[i]);
    const src = await PDFDocument.load(bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  onProgress?.(95, 'Saving merged PDF…');
  return await out.save({ useObjectStreams: true });
}

export function parsePageRanges(input: string, maxPage: number): number[][] {
  const cleaned = input.trim();
  if (!cleaned) throw new Error('Enter at least one page range (for example: 1-3, 4-5).');
  const groups: number[][] = [];
  const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1 || a > maxPage || b > maxPage || a > b) {
        throw new Error(`Invalid page range "${part}". Valid pages are 1 to ${maxPage}.`);
      }
      const list: number[] = [];
      for (let p = a; p <= b; p++) list.push(p - 1);
      groups.push(list);
    } else {
      const p = Number(part);
      if (!Number.isInteger(p) || p < 1 || p > maxPage) {
        throw new Error(`Invalid page number "${part}". Valid pages are 1 to ${maxPage}.`);
      }
      groups.push([p - 1]);
    }
  }
  return groups;
}

export async function splitPdf(
  file: File,
  groups: number[][],
  baseName: string
): Promise<{ blob: Blob; filename: string; isZip: boolean; count: number }> {
  const { PDFDocument } = await getPdfLib();
  const srcBytes = await readFileBytes(file);
  const src = await PDFDocument.load(srcBytes);

  if (groups.length === 1) {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, groups[0]);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save({ useObjectStreams: true });
    return {
      blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
      filename: `${baseName}-part-1.pdf`,
      isZip: false,
      count: 1,
    };
  }

  const JSZip = await getJSZip();
  const zip = new JSZip();
  for (let i = 0; i < groups.length; i++) {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, groups[i]);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save({ useObjectStreams: true });
    zip.file(`${baseName}-part-${i + 1}.pdf`, bytes);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: `${baseName}-split-pdfs.zip`,
    isZip: true,
    count: groups.length,
  };
}

export async function rebuildPdfWithPages(
  file: File,
  order: Array<{ index: number; rotationDelta?: number }>
): Promise<Uint8Array> {
  if (order.length === 0) throw new Error('At least one page must remain in the PDF.');
  const { PDFDocument, degrees } = await getPdfLib();
  const src = await PDFDocument.load(await readFileBytes(file));
  const out = await PDFDocument.create();

  for (const item of order) {
    const [copied] = await out.copyPages(src, [item.index]);
    if (item.rotationDelta) {
      const current = copied.getRotation().angle;
      copied.setRotation(degrees((current + item.rotationDelta + 360) % 360));
    }
    out.addPage(copied);
  }
  return await out.save({ useObjectStreams: true });
}

export async function addPageNumbersToPdf(
  file: File,
  opts: {
    position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
    format: 'number' | 'slash' | 'page-of';
    startNumber: number;
    fontSize: number;
    colorHex: string;
    marginPt: number;
  }
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.load(await readFileBytes(file));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  const clean = opts.colorHex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = opts.startNumber + idx;
    const text =
      opts.format === 'number'
        ? `${num}`
        : opts.format === 'slash'
        ? `${num} / ${opts.startNumber + total - 1}`
        : `Page ${num} of ${opts.startNumber + total - 1}`;

    const textWidth = font.widthOfTextAtSize(text, opts.fontSize);
    let x = (width - textWidth) / 2;
    let y = opts.marginPt;

    if (opts.position.includes('right')) x = width - textWidth - opts.marginPt;
    if (opts.position.includes('left')) x = opts.marginPt;
    if (opts.position.startsWith('top')) y = height - opts.marginPt - opts.fontSize;

    page.drawText(text, {
      x,
      y,
      size: opts.fontSize,
      font,
      color: rgb(r, g, b),
    });
  });

  return await doc.save({ useObjectStreams: true });
}

export interface RenderedUnicodeImage {
  pngBytes: Uint8Array;
  widthPt: number;
  heightPt: number;
}

export type UnicodeTextRenderer = (
  text: string,
  opts: {
    fontSize: number;
    colorHex: string;
    bold?: boolean;
    maxWidthPt?: number;
  }
) => Promise<RenderedUnicodeImage>;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const UNICODE_FONT_STACK =
  '"Plus Jakarta Sans", "Noto Sans Devanagari", "Noto Sans", "Nirmala UI", "Kohinoor Devanagari", "Mangal", system-ui, -apple-system, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

export function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.every((b, idx) => bytes[idx] === b);
}

export function hasJpegSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export function parseHexColor(colorHex: string, fallback = '#1e293b'): { r: number; g: number; b: number; hex: string } {
  const raw = (colorHex || '').trim().replace('#', '');
  const normalized =
    raw.length === 3 && /^[0-9a-f]{3}$/i.test(raw)
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : /^[0-9a-f]{6}$/i.test(raw)
      ? raw
      : fallback.replace('#', '');
  return {
    r: parseInt(normalized.slice(0, 2), 16) / 255,
    g: parseInt(normalized.slice(2, 4), 16) / 255,
    b: parseInt(normalized.slice(4, 6), 16) / 255,
    hex: `#${normalized}`,
  };
}

export function canEncodeWithFont(font: PDFFont, text: string): boolean {
  if (!text) return true;
  try {
    font.encodeText(text.replace(/[\r\n\t]/g, ' '));
    return true;
  } catch {
    return false;
  }
}

export function findUnsupportedChars(font: PDFFont, text: string): string[] {
  const bad = new Set<string>();
  for (const ch of Array.from(text)) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    try {
      font.encodeText(ch);
    } catch {
      bad.add(ch);
    }
  }
  return Array.from(bad);
}

function splitLongToken(token: string, maxWidth: number, measure: (s: string) => number): string[] {
  if (maxWidth <= 0) return [token];
  if (measure(token) <= maxWidth) return [token];
  const chars = Array.from(token);
  const chunks: string[] = [];
  let current = '';
  for (const ch of chars) {
    const next = current + ch;
    if (current && measure(next) > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (s: string) => number
): string[] {
  const safeMax = Math.max(20, maxWidth);
  const out: string[] = [];
  const paragraphs = text.split(/\r?\n/);

  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const leadMatch = para.match(/^[ \t]+/);
    const lead = leadMatch ? leadMatch[0].replace(/\t/g, '  ') : '';
    const tokens = para.trim().split(/\s+/);
    let line = lead;

    for (const token of tokens) {
      const candidate = line && line.trim().length > 0 ? `${line} ${token}` : `${line}${token}`;
      if (measure(candidate) <= safeMax) {
        line = candidate;
        continue;
      }
      if (line && line.trim().length > 0) {
        out.push(line);
        line = '';
      }
      const chunks = splitLongToken(token, safeMax, measure);
      for (let i = 0; i < chunks.length - 1; i++) {
        out.push(chunks[i]);
      }
      line = chunks[chunks.length - 1] || '';
    }
    if (line) out.push(line);
  }
  return out;
}

function getCanvasMeasure(fontSize: number, bold = false): ((s: string) => number) | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.font = `${bold ? '700' : '400'} ${fontSize}px ${UNICODE_FONT_STACK}`;
  return (s: string) => ctx.measureText(s).width;
}

export async function renderUnicodeTextCanvas(
  text: string,
  opts: { fontSize: number; colorHex: string; bold?: boolean; maxWidthPt?: number }
): Promise<RenderedUnicodeImage> {
  if (typeof document === 'undefined') {
    throw new Error(
      `Unicode characters (${Array.from(text).slice(0, 6).join('')}${text.length > 6 ? '…' : ''}) cannot be encoded with PDF StandardFonts outside a browser. Browser Canvas rendering or @pdf-lib/fontkit with a bundled Unicode font is required.`
    );
  }
  const fontSize = Math.max(6, Math.min(120, Number(opts.fontSize) || 12));
  const color = parseHexColor(opts.colorHex);
  const scale = Math.min(3, Math.max(2, Math.round(96 / Math.max(12, fontSize))));
  const fontSpec = `${opts.bold ? '700' : '400'} ${fontSize * scale}px ${UNICODE_FONT_STACK}`;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D context is unavailable for Unicode text rendering.');
  mctx.font = fontSpec;

  const metrics = mctx.measureText(text || ' ');
  const padX = Math.ceil(fontSize * 0.15 * scale);
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent || fontSize * 0.92 * scale);
  const descent = Math.ceil(metrics.actualBoundingBoxDescent || fontSize * 0.34 * scale);
  const padY = Math.ceil(fontSize * 0.14 * scale);

  const rawWidth = Math.max(1, Math.ceil(metrics.width) + padX * 2);
  const rawHeight = Math.max(1, ascent + descent + padY * 2);

  const maxCanvasDim = 4096;
  const clampScale = Math.min(1, maxCanvasDim / rawWidth, maxCanvasDim / rawHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rawWidth * clampScale));
  canvas.height = Math.max(1, Math.round(rawHeight * clampScale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable for Unicode text rendering.');
  ctx.scale(clampScale, clampScale);
  ctx.font = fontSpec;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color.hex;
  ctx.fillText(text, padX, padY + ascent);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to rasterize Unicode text.'))), 'image/png')
  );
  const pngBytes = new Uint8Array(await blob.arrayBuffer());
  let widthPt = rawWidth / scale;
  let heightPt = rawHeight / scale;
  if (opts.maxWidthPt && widthPt > opts.maxWidthPt) {
    const ratio = opts.maxWidthPt / widthPt;
    widthPt = opts.maxWidthPt;
    heightPt *= ratio;
  }
  return { pngBytes, widthPt, heightPt };
}

export async function addWatermarkToPdf(
  file: File,
  opts: {
    text: string;
    opacity: number;
    fontSize: number;
    angleDeg: number;
    colorHex: string;
    unicodeRenderer?: UnicodeTextRenderer;
  }
): Promise<Uint8Array> {
  if (!opts.text.trim()) throw new Error('Enter watermark text first.');
  const { PDFDocument, StandardFonts, rgb, degrees } = await getPdfLib();
  const doc = await PDFDocument.load(await readFileBytes(file));
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontSize = Math.max(8, Math.min(144, Number(opts.fontSize) || 40));
  const angleDeg = Number.isFinite(opts.angleDeg) ? opts.angleDeg : 0;
  const opacity = Math.max(0.05, Math.min(1, Number(opts.opacity) || 0.22));
  const color = parseHexColor(opts.colorHex, '#475569');
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  if (canEncodeWithFont(font, opts.text)) {
    doc.getPages().forEach((page) => {
      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(opts.text, fontSize);
      const th = fontSize * 0.72;
      // Rotate around the text visual center so it stays centered on the page
      const cx = width / 2;
      const cy = height / 2;
      const x = cx - (tw / 2) * cos + (th / 2) * sin;
      const y = cy - (tw / 2) * sin - (th / 2) * cos;
      page.drawText(opts.text, {
        x,
        y,
        size: fontSize,
        font,
        color: rgb(color.r, color.g, color.b),
        opacity,
        rotate: degrees(angleDeg),
      });
    });
  } else {
    const renderer = opts.unicodeRenderer ?? renderUnicodeTextCanvas;
    const unsupported = findUnsupportedChars(font, opts.text);
    let rendered: RenderedUnicodeImage;
    try {
      rendered = await renderer(opts.text, { fontSize, colorHex: color.hex, bold: true });
    } catch {
      throw new Error(
        `Watermark contains characters not supported by built-in PDF fonts (${unsupported.slice(0, 6).join(' ')}). Open in a browser to render Hindi, ₹, or emoji watermarks accurately, or add @pdf-lib/fontkit with a Unicode font for non-browser embedding.`
      );
    }
    const img = await doc.embedPng(rendered.pngBytes);
    doc.getPages().forEach((page) => {
      const { width, height } = page.getSize();
      const maxDiag = Math.min(width, height) * 1.15;
      const scale = rendered.widthPt > maxDiag ? maxDiag / rendered.widthPt : 1;
      const dw = rendered.widthPt * scale;
      const dh = rendered.heightPt * scale;
      const cx = width / 2;
      const cy = height / 2;
      const x = cx - (dw / 2) * cos + (dh / 2) * sin;
      const y = cy - (dw / 2) * sin - (dh / 2) * cos;
      page.drawImage(img, {
        x,
        y,
        width: dw,
        height: dh,
        opacity,
        rotate: degrees(angleDeg),
      });
    });
  }

  return await doc.save({ useObjectStreams: true });
}

export async function imagesToPdf(
  files: File[],
  opts: {
    pageSize: 'a4' | 'letter' | 'fit';
    orientation: 'portrait' | 'landscape';
    marginPt: number;
  },
  onProgress?: (pct: number, label: string) => void
): Promise<Uint8Array> {
  if (files.length === 0) throw new Error('Upload at least one image.');
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.create();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(Math.round(((i + 0.5) / files.length) * 100), `Embedding ${file.name}…`);

    const bytes = await readFileBytes(file);
    if (bytes.byteLength === 0) {
      throw new Error(`Image file "${file.name}" is empty (0 bytes).`);
    }

    const isPngClaim = file.type === 'image/png' || /\.png$/i.test(file.name);
    const isJpegClaim = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    const actualPng = hasPngSignature(bytes);
    const actualJpeg = hasJpegSignature(bytes);

    let embedded;
    if (actualPng) {
      embedded = await doc.embedPng(bytes);
    } else if (actualJpeg) {
      embedded = await doc.embedJpg(bytes);
    } else if (isPngClaim) {
      throw new Error(
        `Invalid PNG file "${file.name}": file content does not match the PNG signature.`
      );
    } else if (isJpegClaim) {
      throw new Error(
        `Invalid JPEG file "${file.name}": file content does not match the JPEG signature.`
      );
    } else {
      // Convert WebP/GIF/BMP via canvas to JPEG first
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Unable to read image: ${file.name}`));
          el.src = url;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', 0.92)
        );
        embedded = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (opts.pageSize === 'fit') {
      const page = doc.addPage([imgW + opts.marginPt * 2, imgH + opts.marginPt * 2]);
      page.drawImage(embedded, {
        x: opts.marginPt,
        y: opts.marginPt,
        width: imgW,
        height: imgH,
      });
    } else {
      const baseW = opts.pageSize === 'a4' ? 595.28 : 612;
      const baseH = opts.pageSize === 'a4' ? 841.89 : 792;
      const pw = opts.orientation === 'portrait' ? baseW : baseH;
      const ph = opts.orientation === 'portrait' ? baseH : baseW;
      const maxW = Math.max(40, pw - opts.marginPt * 2);
      const maxH = Math.max(40, ph - opts.marginPt * 2);
      const scale = Math.min(maxW / imgW, maxH / imgH);
      const dw = imgW * scale;
      const dh = imgH * scale;
      const page = doc.addPage([pw, ph]);
      page.drawImage(embedded, {
        x: (pw - dw) / 2,
        y: (ph - dh) / 2,
        width: dw,
        height: dh,
      });
    }
  }

  onProgress?.(96, 'Finalizing PDF…');
  return await doc.save({ useObjectStreams: true });
}

export async function renderPdfThumbnails(
  file: File,
  maxWidth = 180,
  onProgress?: (pct: number) => void
): Promise<Array<{ pageNumber: number; dataUrl: string; width: number; height: number }>> {
  const pdfjs = await getPdfJs();
  const data = await readFileBytes(file);
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const thumbs: Array<{ pageNumber: number; dataUrl: string; width: number; height: number }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(1, maxWidth / vp1.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
    thumbs.push({
      pageNumber: p,
      dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      width: vp1.width,
      height: vp1.height,
    });
    onProgress?.(Math.round((p / pdf.numPages) * 100));
  }
  await task.destroy();
  return thumbs;
}

export async function pdfToImages(
  file: File,
  opts: { format: 'image/jpeg' | 'image/png'; scale: number; quality: number },
  onProgress?: (pct: number, label: string) => void
): Promise<Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }>> {
  const pdfjs = await getPdfJs();
  const data = await readFileBytes(file);
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const results: Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(Math.round(((p - 0.5) / pdf.numPages) * 100), `Rendering page ${p} of ${pdf.numPages}…`);
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: opts.scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to encode page ${p}`))),
        opts.format,
        opts.format === 'image/png' ? undefined : opts.quality
      )
    );
    results.push({
      pageNumber: p,
      blob,
      dataUrl: canvas.toDataURL(opts.format, opts.format === 'image/png' ? undefined : 0.72),
      width: canvas.width,
      height: canvas.height,
    });
  }
  await task.destroy();
  return results;
}

export async function bundleImagesZip(
  images: Array<{ pageNumber: number; blob: Blob }>,
  baseName: string,
  ext: 'jpg' | 'png'
): Promise<Blob> {
  const JSZip = await getJSZip();
  const zip = new JSZip();
  for (const item of images) {
    zip.file(`${baseName}-page-${String(item.pageNumber).padStart(2, '0')}.${ext}`, item.blob);
  }
  return await zip.generateAsync({ type: 'blob' });
}

export async function compressPdf(
  file: File,
  mode: 'structural' | 'raster',
  rasterQuality: number,
  rasterScale: number,
  onProgress?: (pct: number, label: string) => void
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();

  if (mode === 'structural') {
    onProgress?.(40, 'Optimizing PDF object streams…');
    const src = await PDFDocument.load(await readFileBytes(file));
    const clean = await PDFDocument.create();
    const pages = await clean.copyPages(src, src.getPageIndices());
    pages.forEach((p) => clean.addPage(p));
    onProgress?.(90, 'Saving optimized PDF…');
    return await clean.save({ useObjectStreams: true, addDefaultPage: false });
  }

  // Raster compression mode: best for scanned / image-heavy PDFs
  const pdfjs = await getPdfJs();
  const task = pdfjs.getDocument({ data: await readFileBytes(file) });
  const pdf = await task.promise;
  const out = await PDFDocument.create();

  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(Math.round(((p - 0.5) / pdf.numPages) * 100), `Compressing page ${p} of ${pdf.numPages}…`);
    const page = await pdf.getPage(p);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: rasterScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas } as never).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(`Failed to compress page ${p}`))), 'image/jpeg', rasterQuality)
    );
    const jpg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const newPage = out.addPage([vp1.width, vp1.height]);
    newPage.drawImage(jpg, { x: 0, y: 0, width: vp1.width, height: vp1.height });
  }
  await task.destroy();
  onProgress?.(96, 'Saving compressed PDF…');
  return await out.save({ useObjectStreams: true });
}

export async function extractPdfText(
  file: File,
  onProgress?: (pct: number) => void
): Promise<Array<{ pageNumber: number; text: string }>> {
  const pdfjs = await getPdfJs();
  const task = pdfjs.getDocument({ data: await readFileBytes(file) });
  const pdf = await task.promise;
  const pages: Array<{ pageNumber: number; text: string }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pages.push({ pageNumber: p, text: lines });
    onProgress?.(Math.round((p / pdf.numPages) * 100));
  }
  await task.destroy();
  return pages;
}

export async function textToPdf(
  content: string,
  opts: {
    title?: string;
    pageSize: 'a4' | 'letter';
    fontSize: number;
    marginPt: number;
    unicodeRenderer?: UnicodeTextRenderer;
  }
): Promise<Uint8Array> {
  if (!content.trim() && !opts.title?.trim()) {
    throw new Error('Please enter some text to generate a PDF.');
  }
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const fontSize = Math.max(6, Math.min(72, Number(opts.fontSize) || 11));
  const marginPt = Math.max(16, Math.min(144, Number(opts.marginPt) || 48));
  const pw = opts.pageSize === 'a4' ? 595.28 : 612;
  const ph = opts.pageSize === 'a4' ? 841.89 : 792;
  const maxWidth = pw - marginPt * 2;
  const lineHeight = fontSize * 1.48;
  const renderer = opts.unicodeRenderer ?? renderUnicodeTextCanvas;

  let page = doc.addPage([pw, ph]);
  let y = ph - marginPt;

  const ensureSpace = (needed: number) => {
    if (y < marginPt + needed) {
      page = doc.addPage([pw, ph]);
      y = ph - marginPt;
    }
  };

  const drawWrappedLine = async (
    line: string,
    size: number,
    isBold: boolean,
    colorHex: string,
    targetFont: PDFFont
  ) => {
    if (!line) return;
    if (canEncodeWithFont(targetFont, line)) {
      const c = parseHexColor(colorHex);
      page.drawText(line, {
        x: marginPt,
        y: y - size,
        size,
        font: targetFont,
        color: rgb(c.r, c.g, c.b),
      });
      return;
    }
    const unsupported = findUnsupportedChars(targetFont, line);
    let rendered: RenderedUnicodeImage;
    try {
      rendered = await renderer(line, { fontSize: size, colorHex, bold: isBold, maxWidthPt: maxWidth });
    } catch {
      throw new Error(
        `Text contains characters not supported by built-in PDF fonts (${unsupported.slice(0, 6).join(' ')}). Open in a browser to render Hindi, ₹, or emoji text accurately, or add @pdf-lib/fontkit with a Unicode font for non-browser embedding.`
      );
    }
    const img = await doc.embedPng(rendered.pngBytes);
    const baselineOffset = (rendered.heightPt - size) * 0.45;
    page.drawImage(img, {
      x: marginPt,
      y: y - size - baselineOffset,
      width: rendered.widthPt,
      height: rendered.heightPt,
    });
  };

  const measureFor = (text: string, size: number, isBold: boolean, targetFont: PDFFont) => {
    if (canEncodeWithFont(targetFont, text)) {
      return (s: string) => {
        try {
          return targetFont.widthOfTextAtSize(s, size);
        } catch {
          return s.length * size * 0.62;
        }
      };
    }
    const canvasMeasure = getCanvasMeasure(size, isBold);
    return canvasMeasure ?? ((s: string) => Array.from(s).length * size * 0.68);
  };

  if (opts.title?.trim()) {
    const titleSize = fontSize + 6;
    const titleLH = titleSize * 1.32;
    const titleText = opts.title.trim();
    const titleLines = wrapTextLines(titleText, maxWidth, measureFor(titleText, titleSize, true, bold));
    for (const tLine of titleLines) {
      ensureSpace(titleLH);
      await drawWrappedLine(tLine, titleSize, true, '#0f172a', bold);
      y -= titleLH;
    }
    y -= 6;
    page.drawLine({
      start: { x: marginPt, y: y + 4 },
      end: { x: pw - marginPt, y: y + 4 },
      thickness: 0.75,
      color: rgb(0.8, 0.84, 0.88),
    });
    y -= 12;
  }

  const lines = wrapTextLines(content, maxWidth, measureFor(content, fontSize, false, font));
  for (const line of lines) {
    if (!line.trim()) {
      y -= lineHeight * 0.72;
      ensureSpace(lineHeight);
      continue;
    }
    ensureSpace(lineHeight);
    await drawWrappedLine(line, fontSize, false, '#1e293b', font);
    y -= lineHeight;
  }

  return await doc.save({ useObjectStreams: true });
}

export interface InvoicePdfInput {
  docType: 'INVOICE' | 'QUOTATION' | 'RECEIPT';
  docNo: string;
  date: string;
  fromName: string;
  fromAddress: string;
  toName: string;
  toAddress: string;
  currency: string;
  taxPct: number;
  discountPct: number;
  notes: string;
  items: Array<{ description: string; qty: number; rate: number }>;
  unicodeRenderer?: UnicodeTextRenderer;
}

export async function buildInvoicePdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pw = 595.28;
  const ph = 841.89;
  const marginX = 48;
  const rightX = pw - marginX;
  const topY = ph - 48;
  const bottomMargin = 54;
  const contentW = rightX - marginX;
  const renderer = input.unicodeRenderer ?? renderUnicodeTextCanvas;

  const subtotal = input.items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
  const discount = subtotal * ((Number(input.discountPct) || 0) / 100);
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * ((Number(input.taxPct) || 0) / 100);
  const total = taxable + tax;

  const pages: ReturnType<typeof pdf.addPage>[] = [];
  let page = pdf.addPage([pw, ph]);
  pages.push(page);
  let y = topY;

  const drawTextSafe = async (
    txt: string,
    x: number,
    baselineY: number,
    size = 10,
    opts?: { bold?: boolean; colorHex?: string; align?: 'left' | 'right'; maxWidthPt?: number }
  ) => {
    const clean = txt ?? '';
    if (!clean) return;
    const isBold = Boolean(opts?.bold);
    const colorHex = opts?.colorHex ?? '#1a1f2e';
    const targetFont = isBold ? bold : font;
    const c = parseHexColor(colorHex);
    const align = opts?.align ?? 'left';

    if (canEncodeWithFont(targetFont, clean)) {
      const tw = targetFont.widthOfTextAtSize(clean, size);
      const drawX = align === 'right' ? x - tw : x;
      page.drawText(clean, { x: drawX, y: baselineY, size, font: targetFont, color: rgb(c.r, c.g, c.b) });
      return;
    }

    const unsupported = findUnsupportedChars(targetFont, clean);
    let rendered: RenderedUnicodeImage;
    try {
      rendered = await renderer(clean, {
        fontSize: size,
        colorHex,
        bold: isBold,
        maxWidthPt: opts?.maxWidthPt,
      });
    } catch {
      throw new Error(
        `Invoice contains characters not supported by built-in PDF fonts (${unsupported.slice(0, 6).join(' ')}). Open in a browser to render Hindi, ₹, or emoji text accurately, or add @pdf-lib/fontkit with a Unicode font for non-browser embedding.`
      );
    }
    const img = await pdf.embedPng(rendered.pngBytes);
    const drawX = align === 'right' ? x - rendered.widthPt : x;
    const yOffset = (rendered.heightPt - size) * 0.35;
    page.drawImage(img, {
      x: drawX,
      y: baselineY - yOffset,
      width: rendered.widthPt,
      height: rendered.heightPt,
    });
  };

  const measureField = (text: string, size: number, isBold = false) => {
    const f = isBold ? bold : font;
    if (canEncodeWithFont(f, text)) {
      return (s: string) => {
        try {
          return f.widthOfTextAtSize(s, size);
        } catch {
          return s.length * size * 0.62;
        }
      };
    }
    const cm = getCanvasMeasure(size, isBold);
    return cm ?? ((s: string) => Array.from(s).length * size * 0.68);
  };

  const drawTableHeader = async () => {
    page.drawRectangle({ x: marginX, y: y - 16, width: contentW, height: 22, color: rgb(0.94, 0.96, 0.98) });
    await drawTextSafe('Description', marginX + 8, y - 9, 9, { bold: true });
    await drawTextSafe('Qty', 345, y - 9, 9, { bold: true, align: 'right' });
    await drawTextSafe('Rate', 435, y - 9, 9, { bold: true, align: 'right' });
    await drawTextSafe('Amount', rightX - 8, y - 9, 9, { bold: true, align: 'right' });
    y -= 28;
  };

  const addPage = async (withTableHeader = false) => {
    page = pdf.addPage([pw, ph]);
    pages.push(page);
    y = topY;
    if (withTableHeader) {
      await drawTextSafe(`${input.docType} #${input.docNo} (continued)`, marginX, y - 10, 9, {
        colorHex: '#64748b',
      });
      y -= 22;
      await drawTableHeader();
    }
  };

  // Header
  await drawTextSafe(input.docType, marginX, y - 18, 22, { bold: true, colorHex: '#1c4db8' });
  const metaLine = `#${input.docNo}  |  Date: ${input.date}`;
  await drawTextSafe(metaLine, rightX, y - 14, 10, { align: 'right', maxWidthPt: 260 });
  y -= 42;

  // From / Bill To columns with wrapping
  const colW = contentW / 2 - 14;
  const fromNameLines = wrapTextLines(input.fromName || '', colW, measureField(input.fromName || '', 11, true));
  const toNameLines = wrapTextLines(input.toName || '', colW, measureField(input.toName || '', 11, true));
  const fromAddrLines = wrapTextLines(input.fromAddress || '', colW, measureField(input.fromAddress || '', 9));
  const toAddrLines = wrapTextLines(input.toAddress || '', colW, measureField(input.toAddress || '', 9));

  await drawTextSafe('From:', marginX, y - 8, 9, { bold: true });
  await drawTextSafe('Bill To:', marginX + colW + 28, y - 8, 9, { bold: true });
  y -= 18;

  const maxNameRows = Math.max(fromNameLines.length, toNameLines.length);
  for (let i = 0; i < maxNameRows; i++) {
    if (y - 16 < bottomMargin) await addPage(false);
    if (fromNameLines[i]) await drawTextSafe(fromNameLines[i], marginX, y - 10, 11, { bold: true, maxWidthPt: colW });
    if (toNameLines[i]) await drawTextSafe(toNameLines[i], marginX + colW + 28, y - 10, 11, { bold: true, maxWidthPt: colW });
    y -= 15;
  }
  const maxAddrRows = Math.max(fromAddrLines.length, toAddrLines.length);
  for (let i = 0; i < maxAddrRows; i++) {
    if (y - 14 < bottomMargin) await addPage(false);
    if (fromAddrLines[i]) await drawTextSafe(fromAddrLines[i], marginX, y - 9, 9, { colorHex: '#475569', maxWidthPt: colW });
    if (toAddrLines[i]) await drawTextSafe(toAddrLines[i], marginX + colW + 28, y - 9, 9, { colorHex: '#475569', maxWidthPt: colW });
    y -= 13;
  }

  y -= 20;
  if (y - 60 < bottomMargin) await addPage(false);
  await drawTableHeader();

  // Line items with wrapping & multi-page pagination
  const descColW = 248;
  const rowLineH = 13.5;
  for (const it of input.items) {
    const qty = Number(it.qty) || 0;
    const rate = Number(it.rate) || 0;
    const amt = qty * rate;
    const descLines = wrapTextLines(it.description || '—', descColW, measureField(it.description || '—', 9.5));
    const rowH = Math.max(20, descLines.length * rowLineH + 7);
    if (y - rowH < bottomMargin) {
      await addPage(true);
    }

    const rowTopY = y;
    for (let li = 0; li < descLines.length; li++) {
      await drawTextSafe(descLines[li], marginX + 8, rowTopY - 10 - li * rowLineH, 9.5, { maxWidthPt: descColW });
    }
    await drawTextSafe(String(qty), 345, rowTopY - 10, 9.5, { align: 'right' });
    await drawTextSafe(`${input.currency}${rate.toFixed(2)}`, 435, rowTopY - 10, 9.5, { align: 'right', maxWidthPt: 82 });
    await drawTextSafe(`${input.currency}${amt.toFixed(2)}`, rightX - 8, rowTopY - 10, 9.5, { align: 'right', maxWidthPt: 100 });

    y -= rowH;
    page.drawLine({
      start: { x: marginX, y: y + 4 },
      end: { x: rightX, y: y + 4 },
      thickness: 0.4,
      color: rgb(0.9, 0.92, 0.95),
    });
  }

  // Totals block (keep together on one page)
  const totalsH = 26 + (discount > 0 ? 16 : 0) + 16 + 24;
  if (y - totalsH < bottomMargin) {
    await addPage(false);
  }
  y -= 10;
  page.drawLine({ start: { x: 330, y }, end: { x: rightX, y }, thickness: 0.8, color: rgb(0.8, 0.84, 0.88) });
  y -= 18;
  await drawTextSafe('Subtotal:', 420, y, 9.5, { align: 'right' });
  await drawTextSafe(`${input.currency}${subtotal.toFixed(2)}`, rightX - 8, y, 9.5, { align: 'right', maxWidthPt: 120 });
  y -= 16;
  if (discount > 0) {
    await drawTextSafe(`Discount (${input.discountPct}%):`, 420, y, 9.5, { align: 'right' });
    await drawTextSafe(`-${input.currency}${discount.toFixed(2)}`, rightX - 8, y, 9.5, { align: 'right', maxWidthPt: 120 });
    y -= 16;
  }
  await drawTextSafe(`Tax (${input.taxPct}%):`, 420, y, 9.5, { align: 'right' });
  await drawTextSafe(`${input.currency}${tax.toFixed(2)}`, rightX - 8, y, 9.5, { align: 'right', maxWidthPt: 120 });
  y -= 22;
  await drawTextSafe('Total:', 420, y, 12, { bold: true, align: 'right' });
  await drawTextSafe(`${input.currency}${total.toFixed(2)}`, rightX - 8, y, 12, {
    bold: true,
    colorHex: '#1c4db8',
    align: 'right',
    maxWidthPt: 130,
  });

  // Notes section with wrapping & pagination
  if (input.notes.trim()) {
    const noteLines = wrapTextLines(input.notes.trim(), contentW, measureField(input.notes.trim(), 9));
    y -= 30;
    if (y - 32 < bottomMargin) {
      await addPage(false);
    }
    await drawTextSafe('Notes:', marginX, y, 9, { bold: true });
    y -= 14;
    for (const nLine of noteLines) {
      if (!nLine.trim()) {
        y -= 9;
        continue;
      }
      if (y - 14 < bottomMargin) {
        await addPage(false);
      }
      await drawTextSafe(nLine, marginX, y, 9, { colorHex: '#475569', maxWidthPt: contentW });
      y -= 13;
    }
  }

  // Page footer on multi-page invoices
  if (pages.length > 1) {
    pages.forEach((pg, idx) => {
      const label = `Page ${idx + 1} of ${pages.length}`;
      const lw = font.widthOfTextAtSize(label, 8);
      pg.drawText(label, {
        x: (pw - lw) / 2,
        y: 26,
        size: 8,
        font,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  }

  return await pdf.save({ useObjectStreams: true });
}
