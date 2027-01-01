import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  bundleImagesZip,
  compressPdf,
  extractPdfText,
  getPdfPageCount,
  imagesToPdf,
  inspectPdfMetadata,
  mergePdfs,
  parsePageRanges,
  pdfToImages,
  rebuildPdfWithPages,
  renderPdfThumbnails,
  splitPdf,
  textToPdf,
  type PdfMetadataInfo,
} from '../../lib/pdfEngine';
import { FileComparisonBar } from '../tool/FileComparisonBar';
import { FileDropzone } from '../tool/FileDropzone';

function PdfErr({ msg }: { msg: string }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{msg}</span>
    </div>
  );
}

// 1. MERGE PDF
export function MergePdfTool() {
  const [files, setFiles] = useState<Array<{ id: string; file: File; pages: number | null }>>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; totalInput: number } | null>(null);

  const addFiles = async (incoming: File[]) => {
    setError(null);
    setResult(null);
    const items = await Promise.all(
      incoming.map(async (f, i) => {
        let pages: number | null = null;
        try {
          pages = await getPdfPageCount(f);
        } catch {
          pages = null;
        }
        return { id: `${Date.now()}-${i}-${f.name}`, file: f, pages };
      })
    );
    setFiles((prev) => [...prev, ...items]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setError('Add at least two PDF files to merge.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bytes = await mergePdfs(files.map((f) => f.file), (_pct, label) => setProgress(label));
      const totalInput = files.reduce((s, f) => s + f.file.size, 0);
      setResult({ blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), totalInput });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to merge PDFs. Ensure none are password-protected.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <div className="space-y-6">
      <FileDropzone
        accept="application/pdf,.pdf"
        multiple
        compact={files.length > 0}
        title={files.length > 0 ? 'Add more PDF files' : 'Drop PDF files to merge'}
        formatsLabel="Supports multiple PDFs · Drag-free reorder controls"
        onFiles={addFiles}
      />

      {files.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            {files.length} file{files.length > 1 ? 's' : ''} queued (merged from top to bottom)
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {files.map((item, idx) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white dark:bg-slate-900">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {idx + 1}. {item.file.name}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatBytes(item.file.size)} · {item.pages !== null ? `${item.pages} pages` : 'Page count unreadable'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(idx, 1)} disabled={idx === files.length - 1} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setFiles((p) => p.filter((x) => x.id !== item.id))} className="p-1.5 rounded text-slate-400 hover:text-red-600 cursor-pointer" aria-label="Remove file"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleMerge} disabled={busy || files.length < 2} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Merging…' : 'Merge PDFs'}
            </button>
            <button type="button" onClick={() => { setFiles([]); setResult(null); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
              Clear All
            </button>
          </div>
        </div>
      )}

      {error && <PdfErr msg={error} />}

      {result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={result.totalInput} processedSize={result.blob.size} label="Combined PDF ready" />
          <button type="button" onClick={() => downloadBlob(result.blob, 'filesaathi-merged.pdf')} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download Merged PDF
          </button>
        </div>
      )}
    </div>
  );
}

// 2. SPLIT PDF
export function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [mode, setMode] = useState<'ranges' | 'every'>('ranges');
  const [rangesText, setRangesText] = useState('1-2');
  const [everyN, setEveryN] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ blob: Blob; filename: string; count: number; isZip: boolean } | null>(null);

  const onFile = async (files: File[]) => {
    setError(null);
    setOutput(null);
    try {
      const f = files[0];
      const count = await getPdfPageCount(f);
      setFile(f);
      setPageCount(count);
      setRangesText(count >= 2 ? `1-${Math.ceil(count / 2)}, ${Math.ceil(count / 2) + 1}-${count}` : '1');
    } catch {
      setError('Could not read this PDF. It may be encrypted or damaged.');
    }
  };

  const handleSplit = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      let groups: number[][];
      if (mode === 'ranges') {
        groups = parsePageRanges(rangesText, pageCount);
      } else {
        const step = Math.max(1, everyN);
        groups = [];
        for (let i = 0; i < pageCount; i += step) {
          const g: number[] = [];
          for (let j = i; j < Math.min(pageCount, i + step); j++) g.push(j);
          groups.push(g);
        }
      }
      const res = await splitPdf(file, groups, sanitizeBaseName(file.name));
      setOutput(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Split failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to split" formatsLabel="Exports single PDF or ZIP of split parts" onFiles={onFile} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-sm text-slate-600 dark:text-slate-400">
        Loaded: <strong className="text-slate-900 dark:text-white">{file.name}</strong> ·{' '}
        <span className="font-mono tabular-nums">{pageCount} pages</span> ·{' '}
        <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
      </div>

      <div className="grid grid-cols-2 gap-2 max-w-md">
        <button type="button" onClick={() => setMode('ranges')} className={`h-9 rounded-lg text-sm font-medium border cursor-pointer ${mode === 'ranges' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Custom Ranges</button>
        <button type="button" onClick={() => setMode('every')} className={`h-9 rounded-lg text-sm font-medium border cursor-pointer ${mode === 'every' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Split Every N Pages</button>
      </div>

      {mode === 'ranges' ? (
        <div className="max-w-md">
          <label htmlFor="sp-range" className="block text-xs font-medium mb-1">Page ranges (comma-separated, e.g. 1-2, 3, 4-5)</label>
          <input id="sp-range" type="text" value={rangesText} onChange={(e) => setRangesText(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono" />
        </div>
      ) : (
        <div className="max-w-xs">
          <label htmlFor="sp-every" className="block text-xs font-medium mb-1">Pages per output PDF</label>
          <input id="sp-every" type="number" min={1} max={pageCount} value={everyN} onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
      )}

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSplit} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Split PDF
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {output && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Generated <strong>{output.count}</strong> PDF file{output.count > 1 ? 's' : ''} ({formatBytes(output.blob.size)}).
          </p>
          <button type="button" onClick={() => downloadBlob(output.blob, output.filename)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download {output.isZip ? 'ZIP Archive' : 'PDF'}
          </button>
        </div>
      )}
    </div>
  );
}

// 3. COMPRESS PDF
export function CompressPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'structural' | 'raster'>('raster');
  const [preset, setPreset] = useState<'balanced' | 'strong' | 'max'>('balanced');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Blob | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const cfg = preset === 'balanced' ? { q: 0.72, s: 1.4 } : preset === 'strong' ? { q: 0.52, s: 1.15 } : { q: 0.36, s: 1.0 };
      const bytes = await compressPdf(file, mode, cfg.q, cfg.s, (_p, l) => setProgress(l));
      setResult(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF compression failed.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to compress" formatsLabel="Local processing · Structural or image-level compression" onFiles={(fs) => { setFile(fs[0]); setResult(null); setError(null); }} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-sm text-slate-600 dark:text-slate-400">
        File: <strong className="text-slate-900 dark:text-white">{file.name}</strong> ·{' '}
        <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button type="button" onClick={() => setMode('raster')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'raster' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Scanned / Size-Priority Compression</div>
          <p className="text-xs text-slate-500 mt-1">Re-encodes pages as compressed JPGs inside a fresh PDF. Best for scanned documents and large image PDFs. Text becomes non-selectable.</p>
        </button>
        <button type="button" onClick={() => setMode('structural')} className={`p-4 rounded-lg border text-left cursor-pointer ${mode === 'structural' ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Structural Optimization (Preserve Text)</div>
          <p className="text-xs text-slate-500 mt-1">Keeps selectable vector text intact while optimizing object streams. Savings vary depending on how the original PDF was created.</p>
        </button>
      </div>

      {mode === 'raster' && (
        <div>
          <label className="block text-xs font-medium mb-1.5">Compression strength</label>
          <div className="flex flex-wrap gap-2">
            {([['balanced', 'Balanced clarity'], ['strong', 'Strong compression'], ['max', 'Maximum size reduction']] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setPreset(id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${preset === id ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>{label}</button>
            ))}
          </div>
        </div>
      )}

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Compressing…' : 'Compress PDF'}
        </button>
        <button type="button" onClick={() => { setFile(null); setResult(null); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={file.size} processedSize={result.size} />
          {result.size >= file.size && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              This PDF is already tightly compressed. Try &ldquo;Scanned / Size-Priority Compression&rdquo; with stronger settings if you strictly need a smaller file.
            </p>
          )}
          <button type="button" onClick={() => downloadBlob(result, `${sanitizeBaseName(file.name)}-compressed.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download PDF
          </button>
        </div>
      )}
    </div>
  );
}

// 4. PDF TO JPG / PNG
export function PdfToImagesTool({ defaultFormat = 'image/jpeg' }: { defaultFormat?: 'image/jpeg' | 'image/png' }) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>(defaultFormat);
  const [scale, setScale] = useState(1.8);
  const [quality, setQuality] = useState(0.9);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }>>([]);

  useEffect(() => setFormat(defaultFormat), [defaultFormat]);

  const ext = format === 'image/png' ? 'png' : 'jpg';

  const handleConvert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setPages([]);
    try {
      const out = await pdfToImages(file, { format, scale, quality }, (_p, l) => setProgress(l));
      setPages(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to render PDF pages.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const handleZip = async () => {
    if (!file || pages.length === 0) return;
    const blob = await bundleImagesZip(pages, sanitizeBaseName(file.name), ext);
    downloadBlob(blob, `${sanitizeBaseName(file.name)}-${ext}-pages.zip`);
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title={`Drop a PDF to convert to ${ext.toUpperCase()}`} formatsLabel="Renders every page locally via PDF.js" onFiles={(fs) => { setFile(fs[0]); setPages([]); setError(null); }} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="p2i-fmt" className="block text-xs font-medium mb-1">Output Format</label>
          <select id="p2i-fmt" value={format} onChange={(e) => setFormat(e.target.value as 'image/jpeg' | 'image/png')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
          </select>
        </div>
        <div>
          <label htmlFor="p2i-sc" className="block text-xs font-medium mb-1">Resolution Scale</label>
          <select id="p2i-sc" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value={1.2}>Standard (Fast)</option>
            <option value={1.8}>High Clarity (~130 DPI)</option>
            <option value={2.6}>Crisp Print (~190 DPI)</option>
          </select>
        </div>
        {format === 'image/jpeg' && (
          <div>
            <label className="flex justify-between text-xs font-medium mb-1"><span>JPG Quality</span><span className="font-mono">{Math.round(quality * 100)}%</span></label>
            <input type="range" min={0.4} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-2 accent-blue-700" />
          </div>
        )}
      </div>

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleConvert} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Rendering…' : `Convert to ${ext.toUpperCase()}`}
        </button>
        {pages.length > 1 && (
          <button type="button" onClick={handleZip} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download All ({pages.length} {ext.toUpperCase()}s as ZIP)
          </button>
        )}
        <button type="button" onClick={() => { setFile(null); setPages([]); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {pages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          {pages.map((p) => (
            <div key={p.pageNumber} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-2 bg-slate-50 dark:bg-slate-950">
              <img src={p.dataUrl} alt={`Page ${p.pageNumber}`} className="w-full h-auto rounded border border-slate-200 dark:border-slate-800 bg-white" />
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium font-mono">Page {p.pageNumber}</span>
                <span className="text-slate-500 font-mono tabular-nums">{formatBytes(p.blob.size, 0)}</span>
              </div>
              <button
                type="button"
                onClick={() => downloadBlob(p.blob, `${sanitizeBaseName(file.name)}-page-${p.pageNumber}.${ext}`)}
                className="w-full h-8 rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-blue-500 cursor-pointer"
              >
                Download .{ext}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 5. JPG / PNG TO PDF
export function ImagesToPdfTool() {
  const [files, setFiles] = useState<Array<{ id: string; file: File; url: string }>>([]);
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginPt, setMarginPt] = useState(24);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  useEffect(() => () => { files.forEach((f) => URL.revokeObjectURL(f.url)); }, [files]);

  const addFiles = (incoming: File[]) => {
    setError(null);
    setOutput(null);
    const added = incoming.map((file, i) => ({
      id: `${Date.now()}-${i}-${file.name}`,
      file,
      url: URL.createObjectURL(file),
    }));
    setFiles((prev) => [...prev, ...added]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const t = idx + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[idx], next[t]] = [next[t], next[idx]];
      return next;
    });
  };

  const handleBuild = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await imagesToPdf(files.map((f) => f.file), { pageSize, orientation, marginPt }, (_p, l) => setProgress(l));
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create PDF.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <div className="space-y-6">
      <FileDropzone accept="image/*" multiple compact={files.length > 0} title={files.length > 0 ? 'Add more images' : 'Drop images to combine into a PDF'} formatsLabel="Supports JPG, PNG, WebP · Reorder freely" onFiles={addFiles} />

      {files.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="i2p-ps" className="block text-xs font-medium mb-1">Page Size</label>
              <select id="i2p-ps" value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter</option>
                <option value="fit">Fit to Image Size</option>
              </select>
            </div>
            <div>
              <label htmlFor="i2p-or" className="block text-xs font-medium mb-1">Orientation</label>
              <select id="i2p-or" value={orientation} disabled={pageSize === 'fit'} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-50">
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label htmlFor="i2p-m" className="block text-xs font-medium mb-1">Margin (pt)</label>
              <select id="i2p-m" value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value={0}>No margin (0 pt)</option>
                <option value={18}>Small (18 pt)</option>
                <option value={32}>Standard (32 pt)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {files.map((item, idx) => (
              <div key={item.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-2 bg-slate-50 dark:bg-slate-950">
                <img src={item.url} alt={item.file.name} className="w-full h-28 object-contain rounded bg-white" />
                <div className="text-[11px] truncate text-slate-600 dark:text-slate-400">{idx + 1}. {item.file.name}</div>
                <div className="flex justify-between">
                  <div className="flex gap-1">
                    <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30 cursor-pointer" aria-label="Move left"><ArrowLeft className="w-3 h-3" /></button>
                    <button type="button" onClick={() => move(idx, 1)} disabled={idx === files.length - 1} className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30 cursor-pointer" aria-label="Move right"><ArrowRight className="w-3 h-3" /></button>
                  </div>
                  <button type="button" onClick={() => setFiles((p) => p.filter((x) => x.id !== item.id))} className="p-1 text-slate-400 hover:text-red-600 cursor-pointer" aria-label="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>

          {error && <PdfErr msg={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleBuild} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Building…' : 'Create PDF'}
            </button>
            <button type="button" onClick={() => { files.forEach((f) => URL.revokeObjectURL(f.url)); setFiles([]); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Clear</button>
          </div>
        </>
      )}

      {output && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={() => downloadBlob(output, 'filesaathi-images.pdf')} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download PDF ({formatBytes(output.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 6. VISUAL PDF PAGE ORGANIZER (ROTATE / DELETE / EXTRACT / REORDER)
interface PageCard {
  id: string;
  origIndex: number;
  pageNumber: number;
  dataUrl: string;
  rotationDelta: number;
  selected: boolean;
}

export function PdfOrganizerTool({ mode }: { mode: 'rotate' | 'delete' | 'extract' | 'reorder' }) {
  const [file, setFile] = useState<File | null>(null);
  const [cards, setCards] = useState<PageCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const loadFile = async (files: File[]) => {
    setError(null);
    setOutput(null);
    setLoading(true);
    try {
      const f = files[0];
      const thumbs = await renderPdfThumbnails(f, 160);
      setFile(f);
      setCards(
        thumbs.map((t) => ({
          id: `p-${t.pageNumber}`,
          origIndex: t.pageNumber - 1,
          pageNumber: t.pageNumber,
          dataUrl: t.dataUrl,
          rotationDelta: 0,
          selected: false,
        }))
      );
    } catch {
      setError('Could not load this PDF. Make sure it is not password-protected or corrupted.');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => setCards((p) => p.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)));
  const rotateCard = (id: string, delta: number) => setCards((p) => p.map((c) => (c.id === id ? { ...c, rotationDelta: (c.rotationDelta + delta + 360) % 360 } : c)));
  const rotateAll = (delta: number) => setCards((p) => p.map((c) => ({ ...c, rotationDelta: (c.rotationDelta + delta + 360) % 360 })));
  const moveCard = (idx: number, dir: -1 | 1) => {
    setCards((prev) => {
      const next = [...prev];
      const t = idx + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[idx], next[t]] = [next[t], next[idx]];
      return next;
    });
  };

  const handleSave = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      let targetCards = cards;
      if (mode === 'delete') {
        targetCards = cards.filter((c) => !c.selected);
        if (targetCards.length === 0) throw new Error('You cannot delete every page from the PDF.');
      } else if (mode === 'extract') {
        targetCards = cards.filter((c) => c.selected);
        if (targetCards.length === 0) throw new Error('Select at least one page to extract.');
      }
      const bytes = await rebuildPdfWithPages(
        file,
        targetCards.map((c) => ({ index: c.origIndex, rotationDelta: c.rotationDelta }))
      );
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (!file && !loading) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to load page thumbnails" formatsLabel="Visual browser-based page editing" onFiles={loadFile} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
        <span className="text-sm">Rendering PDF page thumbnails locally…</span>
      </div>
    );
  }

  const actionLabel =
    mode === 'rotate' ? 'Save Rotated PDF' : mode === 'delete' ? 'Remove Selected Pages' : mode === 'extract' ? 'Extract Selected Pages' : 'Save Reordered PDF';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          {mode === 'delete' && 'Click pages you want to remove (marked red).'}
          {mode === 'extract' && 'Click pages you want to keep in the new PDF (marked blue).'}
          {mode === 'rotate' && 'Rotate individual pages or use Rotate All.'}
          {mode === 'reorder' && 'Use arrows to rearrange pages, or reverse the entire order.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {mode === 'rotate' && (
            <button type="button" onClick={() => rotateAll(90)} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer">
              <RotateCw className="w-3.5 h-3.5" /> Rotate All +90°
            </button>
          )}
          {mode === 'reorder' && (
            <button type="button" onClick={() => setCards((p) => [...p].reverse())} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">
              Reverse Order
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {cards.map((c, idx) => {
          const markedDelete = mode === 'delete' && c.selected;
          const markedExtract = mode === 'extract' && c.selected;
          return (
            <div
              key={c.id}
              onClick={() => { if (mode === 'delete' || mode === 'extract') toggleSelect(c.id); }}
              className={`rounded-lg border p-2 space-y-2 transition-colors ${
                mode === 'delete' || mode === 'extract' ? 'cursor-pointer' : ''
              } ${
                markedDelete
                  ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                  : markedExtract
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
              }`}
            >
              <div className="relative flex items-center justify-center bg-white rounded overflow-hidden aspect-[3/4]">
                <img
                  src={c.dataUrl}
                  alt={`Page ${c.pageNumber}`}
                  style={{ transform: `rotate(${c.rotationDelta}deg)` }}
                  className={`max-w-full max-h-full object-contain transition-transform ${markedDelete ? 'opacity-40' : ''}`}
                />
                {markedExtract && (
                  <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-medium">Page {c.pageNumber}</span>
                {mode === 'rotate' && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); rotateCard(c.id, 90); }} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer" title="Rotate +90°">
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}
                {mode === 'reorder' && (
                  <div className="flex gap-0.5">
                    <button type="button" onClick={(e) => { e.stopPropagation(); moveCard(idx, -1); }} disabled={idx === 0} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer" aria-label="Move left"><ArrowLeft className="w-3 h-3" /></button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); moveCard(idx, 1); }} disabled={idx === cards.length - 1} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer" aria-label="Move right"><ArrowRight className="w-3 h-3" /></button>
                  </div>
                )}
                {mode === 'delete' && <span className={`text-[11px] font-semibold ${markedDelete ? 'text-red-700 dark:text-red-400' : 'text-slate-400'}`}>{markedDelete ? 'Remove' : 'Keep'}</span>}
                {mode === 'extract' && <span className={`text-[11px] font-semibold ${markedExtract ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400'}`}>{markedExtract ? 'Selected' : 'Skip'}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSave} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {actionLabel}
        </button>
        <button type="button" onClick={() => { setFile(null); setCards([]); setOutput(null); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {output && file && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-${mode}.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download Updated PDF ({formatBytes(output.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 7. ADD PAGE NUMBERS
export function PdfPageNumbersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right'>('bottom-center');
  const [format, setFormat] = useState<'number' | 'slash' | 'page-of'>('page-of');
  const [startNumber, setStartNumber] = useState(1);
  const [fontSize, setFontSize] = useState(10);
  const [colorHex, setColorHex] = useState('#334155');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await addPageNumbersToPdf(file, { position, format, startNumber, fontSize, colorHex, marginPt: 24 });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to add page numbers.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to add page numbers" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label htmlFor="pn-pos" className="block text-xs font-medium mb-1">Position</label>
          <select id="pn-pos" value={position} onChange={(e) => setPosition(e.target.value as typeof position)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="bottom-center">Bottom Center</option>
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-center">Top Center</option>
            <option value="top-right">Top Right</option>
          </select>
        </div>
        <div>
          <label htmlFor="pn-fmt" className="block text-xs font-medium mb-1">Number Format</label>
          <select id="pn-fmt" value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="page-of">Page 1 of N</option>
            <option value="slash">1 / N</option>
            <option value="number">1, 2, 3</option>
          </select>
        </div>
        <div>
          <label htmlFor="pn-start" className="block text-xs font-medium mb-1">Start Number</label>
          <input id="pn-start" type="number" min={1} value={startNumber} onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex-1">
            <label htmlFor="pn-sz" className="block text-xs font-medium mb-1">Size (pt)</label>
            <input id="pn-sz" type="number" min={7} max={24} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 10)} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono" />
          </div>
          <div>
            <label htmlFor="pn-col" className="block text-xs font-medium mb-1">Color</label>
            <input id="pn-col" type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="w-10 h-10 rounded border border-slate-300 cursor-pointer" />
          </div>
        </div>
      </div>

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Apply Page Numbers
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-numbered.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Numbered PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 8. ADD PDF WATERMARK
export function PdfWatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.22);
  const [fontSize, setFontSize] = useState(44);
  const [angleDeg, setAngleDeg] = useState(35);
  const [colorHex, setColorHex] = useState('#475569');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await addWatermarkToPdf(file, { text, opacity, fontSize, angleDeg, colorHex });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to apply watermark.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to stamp a watermark" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sm:col-span-2">
          <label htmlFor="pwm-txt" className="block text-xs font-medium mb-1">Watermark Text</label>
          <input id="pwm-txt" type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div>
          <label className="flex justify-between text-xs font-medium mb-1"><span>Opacity</span><span className="font-mono">{Math.round(opacity * 100)}%</span></label>
          <input type="range" min={0.05} max={0.85} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full mt-2 accent-blue-700" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex-1">
            <label htmlFor="pwm-sz" className="block text-xs font-medium mb-1">Size</label>
            <input id="pwm-sz" type="number" min={16} max={96} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 40)} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono" />
          </div>
          <div className="flex-1">
            <label htmlFor="pwm-ang" className="block text-xs font-medium mb-1">Angle</label>
            <input id="pwm-ang" type="number" min={-90} max={90} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono" />
          </div>
          <div>
            <label htmlFor="pwm-col" className="block text-xs font-medium mb-1">Color</label>
            <input id="pwm-col" type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="w-10 h-10 rounded border border-slate-300 cursor-pointer" />
          </div>
        </div>
      </div>

      {error && <PdfErr msg={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Apply Watermark
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>

      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-watermarked.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Watermarked PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 9. PDF METADATA VIEWER
export function PdfMetadataTool() {
  const [meta, setMeta] = useState<PdfMetadataInfo | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (files: File[]) => {
    setError(null);
    try {
      const f = files[0];
      const info = await inspectPdfMetadata(f);
      setMeta(info);
      setFileName(f.name);
      setFileSize(f.size);
    } catch {
      setError('Could not inspect this PDF. It may be encrypted or invalid.');
    }
  };

  if (!meta) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to inspect metadata" formatsLabel="Reads document properties & page dimensions locally" onFiles={onFile} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  const rows = [
    ['File Name', fileName],
    ['File Size', formatBytes(fileSize)],
    ['Page Count', String(meta.pageCount)],
    ['Title', meta.title],
    ['Author', meta.author],
    ['Subject', meta.subject],
    ['Keywords', meta.keywords],
    ['Creator Application', meta.creator],
    ['Producer Engine', meta.producer],
    ['Created Date', meta.creationDate],
    ['Modified Date', meta.modificationDate],
  ];

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.map(([k, v]) => (
              <tr key={k}>
                <th className="py-2.5 pr-4 text-left font-medium text-slate-600 dark:text-slate-400 w-48 whitespace-nowrap">{k}</th>
                <td className="py-2.5 text-slate-900 dark:text-white font-mono text-xs sm:text-sm break-all">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-2">Page dimensions ({meta.pages.length} pages)</h3>
        <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 text-xs font-mono tabular-nums">
          {meta.pages.map((p) => (
            <div key={p.index} className="px-3.5 py-2 flex justify-between gap-4">
              <span>Page {p.index}</span>
              <span className="text-slate-600 dark:text-slate-400">
                {p.widthPt} × {p.heightPt} pt ({(p.widthPt * 0.352778).toFixed(0)} × {(p.heightPt * 0.352778).toFixed(0)} mm) · Rotation {p.rotation}°
              </span>
            </div>
          ))}
        </div>
      </div>

      <button type="button" onClick={() => setMeta(null)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
        Inspect Another PDF
      </button>
    </div>
  );
}

// 10. PDF TO TEXT
export function PdfToTextTool() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [copied, setCopied] = useState(false);

  const onFile = async (files: File[]) => {
    setError(null);
    setBusy(true);
    try {
      const f = files[0];
      const pages = await extractPdfText(f);
      setFile(f);
      setPageCount(pages.length);
      const joined = pages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text || '[No selectable text found on this page]'}`).join('\n\n');
      setText(joined);
    } catch {
      setError('Could not extract text from this PDF. It may be encrypted or damaged.');
    } finally {
      setBusy(false);
    }
  };

  if (busy) {
    return (
      <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
        <span className="text-sm">Extracting embedded text locally…</span>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to extract text" formatsLabel="Works with PDFs containing selectable text (not scanned photos)" onFiles={onFile} />
        {error && <PdfErr msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>{file.name} · {pageCount} pages · {text.length.toLocaleString()} characters</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy Text'}
          </button>
          <button type="button" onClick={() => downloadText(text, `${sanitizeBaseName(file.name)}.txt`)} className="h-8 px-3 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Download .txt
          </button>
          <button type="button" onClick={() => { setFile(null); setText(''); }} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Reset</button>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100"
      />
    </div>
  );
}

// 11. TEXT TO PDF
export function TextToPdfTool() {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [fontSize, setFontSize] = useState(11);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTxt = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const t = await f.text();
    setContent(t);
    if (!title) setTitle(sanitizeBaseName(f.name).replace(/-/g, ' '));
  };

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const bytes = await textToPdf(content, { title, pageSize, fontSize, marginPt: 48 });
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      downloadBlob(blob, `${sanitizeBaseName(title || 'notes')}.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6">
          <label htmlFor="t2p-title" className="block text-xs font-medium mb-1">Document Title (optional)</label>
          <input id="t2p-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Semester Revision Notes" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="t2p-ps" className="block text-xs font-medium mb-1">Page Size</label>
          <select id="t2p-ps" value={pageSize} onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="t2p-fs" className="block text-xs font-medium mb-1">Font Size (pt)</label>
          <input id="t2p-fs" type="number" min={8} max={22} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 11)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={11}
        placeholder="Type or paste your text, study notes, or draft here…"
        className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
      />

      <FileDropzone compact accept=".txt,.md,text/plain" title="Or load a .txt / .md file" onFiles={loadTxt} />
      {error && <PdfErr msg={error} />}

      <button type="button" onClick={handleCreate} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} <Download className="w-4 h-4" /> Generate & Download PDF
      </button>
    </div>
  );
}
