import { AlertCircle, Copy, Download, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import { extractPdfText, readFileBytes, textToPdf } from '../../lib/pdfEngine';
import { FileDropzone } from '../tool/FileDropzone';

function Err({ msg }: { msg: string }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{msg}</span>
    </div>
  );
}

// Helper: extract positioned rows per PDF page
async function extractPositionedRows(file: File): Promise<Array<{ pageNumber: number; rows: string[][] }>> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: await readFileBytes(file) });
  const pdf = await task.promise;
  const pages: Array<{ pageNumber: number; rows: string[][] }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = new Map<number, Array<{ x: number; text: string }>>();
    content.items.forEach((it) => {
      if (!('str' in it) || !it.str.trim()) return;
      const yKey = Math.round(it.transform[5] / 5) * 5;
      const arr = lines.get(yKey) || [];
      arr.push({ x: it.transform[4], text: it.str.trim() });
      lines.set(yKey, arr);
    });
    const sorted = Array.from(lines.keys()).sort((a, b) => b - a);
    pages.push({
      pageNumber: p,
      rows: sorted.map((y) => lines.get(y)!.sort((a, b) => a.x - b.x).map((c) => c.text)),
    });
  }
  await task.destroy();
  return pages;
}

// 1. PDF TO WORD (DOCX)
export function PdfToDocxTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'editable' | 'visual'>('editable');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleConvert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, PageBreak } = await import('docx');
      const children = [];

      if (mode === 'editable') {
        setProgress('Extracting structured text…');
        const pages = await extractPositionedRows(file);
        for (let pi = 0; pi < pages.length; pi++) {
          const pg = pages[pi];
          children.push(
            new Paragraph({
              text: `Page ${pg.pageNumber}`,
              heading: HeadingLevel.HEADING_3,
            })
          );
          for (const row of pg.rows) {
            children.push(new Paragraph({ children: [new TextRun(row.join('   '))] }));
          }
          if (pi < pages.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
        }
      } else {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
        const task = pdfjs.getDocument({ data: await readFileBytes(file) });
        const pdf = await task.promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          setProgress(`Rendering page ${p} of ${pdf.numPages}…`);
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas } as never).promise;
          const blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), 'image/png')
          );
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const targetW = 580;
          const targetH = Math.round((canvas.height / canvas.width) * targetW);
          children.push(
            new Paragraph({
              children: [new ImageRun({ data: bytes, transformation: { width: targetW, height: targetH }, type: 'png' })],
            })
          );
          if (p < pdf.numPages) children.push(new Paragraph({ children: [new PageBreak()] }));
        }
        await task.destroy();
      }

      const doc = new Document({ sections: [{ children }] });
      const blob = await Packer.toBlob(doc);
      downloadBlob(blob, `${sanitizeBaseName(file.name)}.docx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF to Word conversion failed.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to convert to Word (.docx)" formatsLabel="Choose editable text mode or visual page layout mode" onFiles={(fs) => { setFile(fs[0]); setError(null); }} />;

  return (
    <div className="space-y-5 max-w-xl">
      <div className="text-sm text-slate-600 dark:text-slate-400">File: <strong className="text-slate-900 dark:text-white">{file.name}</strong> ({formatBytes(file.size)})</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button type="button" onClick={() => setMode('editable')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'editable' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold">Editable Text DOCX</div>
          <p className="text-xs text-slate-500 mt-1">Extracts paragraphs and lines into editable Word text. Complex floating graphics are simplified.</p>
        </button>
        <button type="button" onClick={() => setMode('visual')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'visual' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold">Visual Fidelity DOCX</div>
          <p className="text-xs text-slate-500 mt-1">Places rendered high-resolution PDF pages onto Word sheets to preserve exact visual appearance.</p>
        </button>
      </div>
      {error && <Err msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleConvert} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Building DOCX…' : <><Download className="w-4 h-4" /> Convert & Download .docx</>}
        </button>
        <button type="button" onClick={() => setFile(null)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 2. PDF TO EXCEL (XLSX)
export function PdfToXlsxTool() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConvert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const XLSX = await import('xlsx');
      const pages = await extractPositionedRows(file);
      const wb = XLSX.utils.book_new();
      pages.forEach((pg) => {
        const ws = XLSX.utils.aoa_to_sheet(pg.rows.length > 0 ? pg.rows : [['No selectable text found']]);
        XLSX.utils.book_append_sheet(wb, ws, `Page_${pg.pageNumber}`.slice(0, 31));
      });
      const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      downloadBlob(
        new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `${sanitizeBaseName(file.name)}.xlsx`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF to Excel conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to extract rows into Excel (.xlsx)" formatsLabel="Creates one worksheet per PDF page with real spreadsheet cells" onFiles={(fs) => { setFile(fs[0]); setError(null); }} />;

  return (
    <div className="space-y-4 max-w-lg">
      <p className="text-sm text-slate-600 dark:text-slate-400">Loaded: <strong>{file.name}</strong> ({formatBytes(file.size)}). Positional text items are grouped into Excel rows and columns locally.</p>
      {error && <Err msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleConvert} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} <Download className="w-4 h-4" /> Export .xlsx Workbook
        </button>
        <button type="button" onClick={() => setFile(null)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 3. PDF TO POWERPOINT (PPTX)
export function PdfToPptxTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'image' | 'editable'>('image');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleConvert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const PptxGenJS = (await import('pptxgenjs')).default;
      const pptx = new PptxGenJS();
      pptx.layout = 'LAYOUT_16x9';

      if (mode === 'editable') {
        setProgress('Extracting text for slides…');
        const pages = await extractPdfText(file);
        pages.forEach((pg) => {
          const slide = pptx.addSlide();
          slide.addText(`Slide ${pg.pageNumber}`, { x: 0.5, y: 0.35, w: 9, h: 0.5, fontSize: 18, bold: true, color: '0F172A' });
          slide.addText(pg.text || '[No selectable text]', { x: 0.5, y: 1.0, w: 9, h: 4.2, fontSize: 12, color: '334155', valign: 'top' });
        });
      } else {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
        const task = pdfjs.getDocument({ data: await readFileBytes(file) });
        const pdf = await task.promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          setProgress(`Rendering slide ${p} of ${pdf.numPages}…`);
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas } as never).promise;
          const slide = pptx.addSlide();
          slide.addImage({
            data: canvas.toDataURL('image/png'),
            x: 0.2,
            y: 0.2,
            w: 9.6,
            h: 5.2,
            sizing: { type: 'contain', w: 9.6, h: 5.2 },
          });
        }
        await task.destroy();
      }
      await pptx.writeFile({ fileName: `${sanitizeBaseName(file.name)}.pptx` });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF to PowerPoint conversion failed.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to convert to PowerPoint (.pptx)" formatsLabel="Visual slide images or editable text slides" onFiles={(fs) => { setFile(fs[0]); setError(null); }} />;

  return (
    <div className="space-y-5 max-w-xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button type="button" onClick={() => setMode('image')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'image' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold">Page-as-Image Slides</div>
          <p className="text-xs text-slate-500 mt-1">Preserves exact visual layout, charts, and diagrams cleanly.</p>
        </button>
        <button type="button" onClick={() => setMode('editable')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'editable' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold">Editable Text Slides</div>
          <p className="text-xs text-slate-500 mt-1">Creates editable text boxes per PDF page.</p>
        </button>
      </div>
      {error && <Err msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleConvert} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Creating slides…' : <><Download className="w-4 h-4" /> Download .pptx</>}
        </button>
        <button type="button" onClick={() => setFile(null)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 4. PDF TO HTML / MARKDOWN / RTF / CSV
export function PdfToMarkupTool({ target = 'html' }: { target?: 'html' | 'markdown' | 'rtf' | 'csv' }) {
  const [file, setFile] = useState<File | null>(null);
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ext = target === 'markdown' ? 'md' : target;

  const run = async (files: File[]) => {
    setBusy(true);
    setError(null);
    try {
      const f = files[0];
      const pages = await extractPositionedRows(f);
      let text = '';
      if (target === 'html') {
        const body = pages
          .map((pg) => `<section>\n  <h2>Page ${pg.pageNumber}</h2>\n${pg.rows.map((r) => `  <p>${r.join(' ').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('\n')}\n</section>`)
          .join('\n\n');
        text = `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>${sanitizeBaseName(f.name)}</title></head>\n<body>\n${body}\n</body>\n</html>`;
      } else if (target === 'markdown') {
        text = pages.map((pg) => `## Page ${pg.pageNumber}\n\n${pg.rows.map((r) => r.join(' ')).join('\n\n')}`).join('\n\n---\n\n');
      } else if (target === 'rtf') {
        const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}');
        const body = pages.map((pg) => `\\b Page ${pg.pageNumber}\\b0\\par\n${pg.rows.map((r) => `${esc(r.join(' '))}\\par`).join('\n')}`).join('\\page\n');
        text = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Helvetica;}}\\f0\\fs22\n${body}\n}`;
      } else {
        text = pages.flatMap((pg) => pg.rows.map((r) => [String(pg.pageNumber), ...r].map((c) => `"${c.replace(/"/g, '""')}"`).join(','))).join('\n');
      }
      setFile(f);
      setOutput(text);
    } catch {
      setError('Could not convert this PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (busy) return <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin text-blue-700" /> Converting PDF locally…</div>;
  if (!file) return <FileDropzone accept="application/pdf,.pdf" title={`Drop a PDF to convert to ${target.toUpperCase()}`} onFiles={run} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => downloadText(output, `${sanitizeBaseName(file.name)}.${ext}`)} className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Download .{ext}</button>
        <button type="button" onClick={() => navigator.clipboard.writeText(output)} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy</button>
        <button type="button" onClick={() => { setFile(null); setOutput(''); }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Reset</button>
      </div>
      {error && <Err msg={error} />}
      <textarea readOnly value={output} rows={12} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
    </div>
  );
}

// 5. WORD (DOCX) CONVERTER (TO PDF / TXT / HTML / MARKDOWN)
export function DocxConverterTool({ target = 'pdf' }: { target?: 'pdf' | 'txt' | 'html' | 'markdown' }) {
  const [file, setFile] = useState<File | null>(null);
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (files: File[]) => {
    setError(null);
    setBusy(true);
    try {
      const f = files[0];
      const mammoth = await import('mammoth');
      const arrayBuffer = await f.arrayBuffer();
      const rawRes = await mammoth.extractRawText({ arrayBuffer });
      const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
      setFile(f);

      if (target === 'txt') {
        setOutput(rawRes.value);
      } else if (target === 'html') {
        setOutput(`<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>${sanitizeBaseName(f.name)}</title></head>\n<body>\n${htmlRes.value}\n</body>\n</html>`);
      } else if (target === 'markdown') {
        const md = htmlRes.value
          .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
          .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
          .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
          .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
          .replace(/<\/p>/gi, '\n\n')
          .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
          .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
          .trim();
        setOutput(md);
      } else {
        setOutput(rawRes.value);
      }
    } catch {
      setError('Could not parse this .docx file. Ensure it is a valid modern Word document (not legacy .doc).');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!file) return;
    const bytes = await textToPdf(output, { title: sanitizeBaseName(file.name).replace(/-/g, ' '), pageSize: 'a4', fontSize: 11, marginPt: 48 });
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(file.name)}.pdf`);
  };

  if (busy) return <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin text-blue-700" /> Reading DOCX locally…</div>;
  if (!file) return <FileDropzone accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" title={`Drop a Word (.docx) file to convert to ${target.toUpperCase()}`} formatsLabel="Browser-side extraction · Complex floating layouts may simplify" onFiles={onFile} />;

  return (
    <div className="space-y-4">
      {target === 'pdf' && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          Browser DOCX-to-PDF note: Text and paragraph flow are converted cleanly without uploading your file. Complex Word tables, embedded graphics, and custom fonts require a server-side LibreOffice engine for exact visual parity.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {target === 'pdf' ? (
          <button type="button" onClick={handleDownloadPdf} className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Download PDF</button>
        ) : (
          <button type="button" onClick={() => downloadText(output, `${sanitizeBaseName(file.name)}.${target === 'markdown' ? 'md' : target}`)} className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Download .{target === 'markdown' ? 'md' : target}</button>
        )}
        <button type="button" onClick={() => navigator.clipboard.writeText(output)} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy</button>
        <button type="button" onClick={() => { setFile(null); setOutput(''); }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Reset</button>
      </div>
      {error && <Err msg={error} />}
      <textarea value={output} onChange={(e) => setOutput(e.target.value)} rows={12} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
    </div>
  );
}

// 6. EXCEL (XLSX) <-> CSV / JSON / PDF
export function SpreadsheetConverterTool({ mode }: { mode: 'xlsx-to-csv' | 'xlsx-to-json' | 'xlsx-to-pdf' | 'csv-to-xlsx' | 'csv-to-pdf' }) {
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [workbook, setWorkbook] = useState<unknown>(null);

  const onFile = async (files: File[]) => {
    setError(null);
    try {
      const f = files[0];
      if (f.size > 10 * 1024 * 1024) {
        setError('Spreadsheet exceeds the 10 MB browser limit for safe local processing.');
        return;
      }
      const XLSX = await import('xlsx');
      const data = await f.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array', cellFormula: false, cellHTML: false });
      setFile(f);
      setWorkbook(wb);
      setSheets(wb.SheetNames);
      const first = wb.SheetNames[0];
      setActiveSheet(first);
      const ws = wb.Sheets[first];
      if (mode === 'xlsx-to-json') {
        setPreview(JSON.stringify(XLSX.utils.sheet_to_json(ws, { defval: '' }), null, 2));
      } else {
        setPreview(XLSX.utils.sheet_to_csv(ws));
      }
    } catch {
      setError('Could not read spreadsheet file.');
    }
  };

  const handleDownload = async () => {
    if (!file || !workbook) return;
    const XLSX = await import('xlsx');
    const wb = workbook as import('xlsx').WorkBook;
    const ws = wb.Sheets[activeSheet];
    const base = sanitizeBaseName(file.name);

    if (mode === 'xlsx-to-csv') {
      downloadText(XLSX.utils.sheet_to_csv(ws), `${base}.csv`, 'text/csv;charset=utf-8');
    } else if (mode === 'xlsx-to-json') {
      downloadText(JSON.stringify(XLSX.utils.sheet_to_json(ws, { defval: '' }), null, 2), `${base}.json`, 'application/json');
    } else if (mode === 'csv-to-xlsx') {
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}.xlsx`);
    } else {
      const csvText = XLSX.utils.sheet_to_csv(ws).replace(/,/g, '  |  ');
      const bytes = await textToPdf(csvText, { title: `${base} (${activeSheet})`, pageSize: 'a4', fontSize: 8.5, marginPt: 36 });
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${base}.pdf`);
    }
  };

  const accept = mode.startsWith('csv') ? '.csv,text/csv' : '.xlsx,.xls,.ods';
  if (!file) return <FileDropzone accept={accept} title={`Drop a ${mode.startsWith('csv') ? 'CSV' : 'Excel (.xlsx / .xls)'} file`} formatsLabel="Processed locally via SheetJS" onFiles={onFile} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-600 dark:text-slate-400">Loaded: <strong>{file.name}</strong></div>
        {sheets.length > 1 && (
          <select
            value={activeSheet}
            onChange={async (e) => {
              const s = e.target.value;
              setActiveSheet(s);
              const XLSX = await import('xlsx');
              const wb = workbook as import('xlsx').WorkBook;
              setPreview(mode === 'xlsx-to-json' ? JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: '' }), null, 2) : XLSX.utils.sheet_to_csv(wb.Sheets[s]));
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            {sheets.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>
      {error && <Err msg={error} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={handleDownload} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Output
        </button>
        <button type="button" onClick={() => { setFile(null); setPreview(''); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      <textarea readOnly value={preview.slice(0, 12000)} rows={11} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
    </div>
  );
}

// 7. MARKDOWN / HTML TO PDF
export function MarkupToPdfTool({ mode = 'markdown' }: { mode?: 'markdown' | 'html' }) {
  const [input, setInput] = useState(
    mode === 'markdown'
      ? '# Study Notes\n\n## Key Points\n- Write clear concise points\n- Export directly to A4 PDF\n\nAll processing happens locally in your browser.'
      : '<h1>Document Heading</h1>\n<p>Paste HTML markup here to strip tags cleanly and export as a readable PDF.</p>'
  );
  const [title, setTitle] = useState('Converted Document');
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    setBusy(true);
    try {
      const plain = input
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/^#{1,6}\s*/gm, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
      const bytes = await textToPdf(plain, { title, pageSize: 'a4', fontSize: 11, marginPt: 48 });
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(title)}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="max-w-sm">
        <label className="block text-xs font-medium mb-1">PDF Title</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
      </div>
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={11} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs sm:text-sm" />
      <button type="button" onClick={handleDownload} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} <Download className="w-4 h-4" /> Export PDF
      </button>
    </div>
  );
}

// 8. OCR IMAGE & PDF TO TEXT (LAZY-LOADED TESSERACT.JS)
export function OcrTool({ sourceType = 'image' }: { sourceType?: 'image' | 'pdf' }) {
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState('eng');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [pct, setPct] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setText('');
    setPct(0);
    try {
      const { createWorker } = await import('tesseract.js');
      setStatus('Loading OCR language engine…');
      const worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status) setStatus(m.status);
          if (typeof m.progress === 'number') setPct(Math.round(m.progress * 100));
        },
      });

      if (sourceType === 'image') {
        const res = await worker.recognize(file);
        setText(res.data.text);
      } else {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
        const task = pdfjs.getDocument({ data: await readFileBytes(file) });
        const pdf = await task.promise;
        const parts: string[] = [];
        const maxPages = Math.min(pdf.numPages, 15);
        for (let p = 1; p <= maxPages; p++) {
          setStatus(`Recognizing page ${p} of ${maxPages}…`);
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas } as never).promise;
          const res = await worker.recognize(canvas);
          parts.push(`--- Page ${p} ---\n${res.data.text.trim()}`);
        }
        await task.destroy();
        if (pdf.numPages > 15) {
          parts.push(`\n[Note: OCR limited to first 15 pages in browser to protect memory. Split larger PDFs first.]`);
        }
        setText(parts.join('\n\n'));
      }
      await worker.terminate();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OCR failed. Ensure internet access is available on first language pack download.');
    } finally {
      setBusy(false);
      setStatus('');
    }
  };

  if (!file) {
    return (
      <FileDropzone
        accept={sourceType === 'pdf' ? 'application/pdf,.pdf' : 'image/*'}
        title={sourceType === 'pdf' ? 'Drop a scanned PDF to run OCR' : 'Drop a photo or scanned document image to extract text'}
        formatsLabel="Powered by local Tesseract.js WASM (downloads language pack on first run)"
        onFiles={(fs) => { setFile(fs[0]); setText(''); setError(null); }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">Document Language</label>
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="eng">English (eng)</option>
            <option value="hin">Hindi (hin)</option>
            <option value="spa">Spanish (spa)</option>
            <option value="fra">French (fra)</option>
            <option value="deu">German (deu)</option>
          </select>
        </div>
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? `${status} ${pct}%` : 'Run OCR'}
        </button>
        <button type="button" onClick={() => { setFile(null); setText(''); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {busy && (
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-blue-700 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}

      {error && <Err msg={error} />}

      {text && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigator.clipboard.writeText(text)} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy Text</button>
            <button type="button" onClick={() => downloadText(text, `${sanitizeBaseName(file.name)}-ocr.txt`)} className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Download .txt</button>
            <button type="button" onClick={async () => {
              const bytes = await textToPdf(text, { title: sanitizeBaseName(file.name), pageSize: 'a4', fontSize: 10.5, marginPt: 44 });
              downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(file.name)}-searchable.pdf`);
            }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Export Text PDF</button>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs sm:text-sm" />
        </div>
      )}
    </div>
  );
}
