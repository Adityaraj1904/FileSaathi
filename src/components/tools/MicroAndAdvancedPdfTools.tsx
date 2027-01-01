import { AlertCircle, Check, Copy, Download, Loader2, PenTool, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import {
  extractPdfText,
  getPdfPageCount,
  inspectPdfMetadata,
  parsePageRanges,
  readFileBytes,
  renderPdfThumbnails,
} from '../../lib/pdfEngine';
import { FileComparisonBar } from '../tool/FileComparisonBar';
import { FileDropzone } from '../tool/FileDropzone';

function ErrBox({ msg }: { msg: string }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{msg}</span>
    </div>
  );
}

const PAPER_SIZES_PT: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  a3: [841.89, 1190.55],
  a5: [419.53, 595.28],
  letter: [612, 792],
  legal: [612, 1008],
};

function gridForCount(count: number): { cols: number; rows: number } {
  const map: Record<number, { cols: number; rows: number }> = {
    2: { cols: 1, rows: 2 },
    4: { cols: 2, rows: 2 },
    6: { cols: 2, rows: 3 },
    8: { cols: 2, rows: 4 },
    9: { cols: 3, rows: 3 },
    12: { cols: 3, rows: 4 },
    16: { cols: 4, rows: 4 },
    20: { cols: 4, rows: 5 },
    25: { cols: 5, rows: 5 },
    30: { cols: 5, rows: 6 },
    32: { cols: 4, rows: 8 },
  };
  return map[count] || { cols: 2, rows: 2 };
}

function rgbFromHex(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return {
    r: parseInt(full.slice(0, 2), 16) / 255,
    g: parseInt(full.slice(2, 4), 16) / 255,
    b: parseInt(full.slice(4, 6), 16) / 255,
  };
}

// 1. MICRO PDF MAKER — MULTIPLE PAGES ON ONE A4 SHEET (VECTOR N-UP)
export function MicroPdfMakerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbs, setThumbs] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);
  const [perSheet, setPerSheet] = useState(4);
  const [customMode, setCustomMode] = useState(false);
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(2);
  const [paper, setPaper] = useState<'a4' | 'a3' | 'a5' | 'letter' | 'legal'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginPt, setMarginPt] = useState(18);
  const [gapPt, setGapPt] = useState(10);
  const [borders, setBorders] = useState(true);
  const [rangeText, setRangeText] = useState('');
  const [order, setOrder] = useState<'ltr' | 'rtl'>('ltr');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ blob: Blob; sheets: number } | null>(null);

  const onFile = async (files: File[]) => {
    setError(null);
    setOutput(null);
    try {
      const f = files[0];
      const count = await getPdfPageCount(f);
      setFile(f);
      setPageCount(count);
      setRangeText(`1-${count}`);
      // Load preview thumbnails for up to first 32 pages
      const t = await renderPdfThumbnails(f, 120);
      setThumbs(t.slice(0, 32));
    } catch {
      setError('Could not open this PDF. Ensure it is not password-protected or damaged.');
    }
  };

  const applyPreset = (n: number, orient?: 'portrait' | 'landscape') => {
    setCustomMode(false);
    setPerSheet(n);
    const g = gridForCount(n);
    setCols(g.cols);
    setRows(g.rows);
    if (orient) setOrientation(orient);
  };

  const effCols = Math.max(1, Math.min(10, cols));
  const effRows = Math.max(1, Math.min(12, rows));
  const capacity = effCols * effRows;

  const handleGenerate = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setOutput(null);
    try {
      const { PDFDocument, rgb } = await import('pdf-lib');
      const srcBytes = await readFileBytes(file);
      const srcDoc = await PDFDocument.load(srcBytes);
      const total = srcDoc.getPageCount();

      const groups = rangeText.trim()
        ? parsePageRanges(rangeText, total)
        : [Array.from({ length: total }, (_, i) => i)];
      const selectedIndices = groups.flat();
      if (selectedIndices.length === 0) throw new Error('Select at least one page.');

      const outDoc = await PDFDocument.create();
      const [baseW, baseH] = PAPER_SIZES_PT[paper];
      const pw = orientation === 'portrait' ? baseW : baseH;
      const ph = orientation === 'portrait' ? baseH : baseW;

      const cellW = Math.max(12, (pw - marginPt * 2 - gapPt * (effCols - 1)) / effCols);
      const cellH = Math.max(12, (ph - marginPt * 2 - gapPt * (effRows - 1)) / effRows);

      const embeddedAll = await outDoc.embedPages(srcDoc.getPages().filter((_, i) => selectedIndices.includes(i)));
      // Keep exact requested order (handles duplicates or custom order ranges)
      const srcPages = srcDoc.getPages();
      const indexMap = new Map<number, number>();
      const uniqueSelected = Array.from(new Set(selectedIndices));
      const uniqueEmbedded = await outDoc.embedPages(uniqueSelected.map((i) => srcPages[i]));
      uniqueSelected.forEach((origIdx, pos) => indexMap.set(origIdx, pos));
      void embeddedAll;

      let sheetCount = 0;
      for (let start = 0; start < selectedIndices.length; start += capacity) {
        const sheet = outDoc.addPage([pw, ph]);
        sheetCount += 1;
        const slice = selectedIndices.slice(start, start + capacity);

        slice.forEach((origIdx, slot) => {
          const emb = uniqueEmbedded[indexMap.get(origIdx)!];
          const r = Math.floor(slot / effCols);
          const rawCol = slot % effCols;
          const c = order === 'ltr' ? rawCol : effCols - 1 - rawCol;

          const x = marginPt + c * (cellW + gapPt);
          const y = ph - marginPt - (r + 1) * cellH - r * gapPt;

          const scale = Math.min(cellW / emb.width, cellH / emb.height);
          const dw = emb.width * scale;
          const dh = emb.height * scale;

          sheet.drawPage(emb, {
            x: x + (cellW - dw) / 2,
            y: y + (cellH - dh) / 2,
            width: dw,
            height: dh,
          });

          if (borders) {
            sheet.drawRectangle({
              x,
              y,
              width: cellW,
              height: cellH,
              borderColor: rgb(0.75, 0.78, 0.82),
              borderWidth: 0.5,
            });
          }
        });
      }

      const bytes = await outDoc.save({ useObjectStreams: true });
      setOutput({ blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), sheets: sheetCount });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to build Micro PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone
          accept="application/pdf,.pdf"
          title="Drop a PDF to create a compact Micro PDF sheet"
          formatsLabel="Vector-sharp N-up layout (2 to 32+ pages per sheet) · Local processing"
          onFiles={onFile}
        />
        {error && <ErrBox msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-400">
        <span><strong className="text-slate-900 dark:text-white">{file.name}</strong> · {pageCount} pages</span>
        <span className="font-mono text-xs tabular-nums">
          Output: {Math.ceil(pageCount / capacity)} sheet{Math.ceil(pageCount / capacity) === 1 ? '' : 's'} ({capacity} pages/sheet)
        </span>
      </div>

      {/* Useful Study Presets */}
      <div>
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">Quick student presets</span>
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Study Notes — 4 / sheet', n: 4, o: 'portrait' as const },
            { label: 'Compact Notes — 8 / sheet', n: 8, o: 'landscape' as const },
            { label: 'Ultra Compact — 16 / sheet', n: 16, o: 'portrait' as const },
            { label: 'Extreme Compact — 25 / sheet', n: 25, o: 'portrait' as const },
          ].map((p) => (
            <button
              key={p.n}
              type="button"
              onClick={() => applyPreset(p.n, p.o)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                !customMode && perSheet === p.n
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Sheet Preview */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-5 flex flex-col items-center">
          <span className="text-xs text-slate-500 mb-3">Sheet 1 live layout preview ({paper.toUpperCase()} {orientation})</span>
          <div
            className="bg-white shadow-md w-full max-w-[300px] border border-slate-300 p-2 grid"
            style={{
              aspectRatio: orientation === 'portrait' ? `${PAPER_SIZES_PT[paper][0]} / ${PAPER_SIZES_PT[paper][1]}` : `${PAPER_SIZES_PT[paper][1]} / ${PAPER_SIZES_PT[paper][0]}`,
              gridTemplateColumns: `repeat(${effCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${effRows}, minmax(0, 1fr))`,
              gap: `${Math.max(2, Math.round(gapPt / 4))}px`,
              direction: order,
            }}
          >
            {Array.from({ length: capacity }, (_, i) => {
              const t = thumbs[i];
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center overflow-hidden bg-slate-50 ${borders ? 'border border-slate-300' : ''}`}
                >
                  {t ? (
                    <img src={t.dataUrl} alt={`Page ${t.pageNumber}`} className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[9px] font-mono text-slate-300">{i + 1}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Settings */}
        <div className="lg:col-span-7 space-y-4">
          <div>
            <label htmlFor="mp-count" className="block text-xs font-medium mb-1">Pages per sheet</label>
            <div className="flex flex-wrap gap-1.5">
              {[2, 4, 6, 8, 9, 12, 16, 20, 25, 30, 32].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => applyPreset(n)}
                  className={`w-10 h-8 rounded border text-xs font-mono cursor-pointer ${
                    !customMode && perSheet === n ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCustomMode(true)}
                className={`px-3 h-8 rounded border text-xs font-medium cursor-pointer ${
                  customMode ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                Custom
              </button>
            </div>
          </div>

          {customMode && (
            <div className="grid grid-cols-2 gap-3 max-w-xs">
              <div>
                <label className="block text-xs font-medium mb-1">Columns (1–10)</label>
                <input type="number" min={1} max={10} value={cols} onChange={(e) => setCols(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Rows (1–12)</label>
                <input type="number" min={1} max={12} value={rows} onChange={(e) => setRows(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Paper Size</label>
              <select value={paper} onChange={(e) => setPaper(e.target.value as typeof paper)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="a4">A4</option>
                <option value="a3">A3</option>
                <option value="a5">A5</option>
                <option value="letter">Letter</option>
                <option value="legal">Legal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Orientation</label>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Margin (pt)</label>
              <input type="number" min={0} max={72} value={marginPt} onChange={(e) => setMarginPt(Math.max(0, Number(e.target.value) || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Gap (pt)</label>
              <input type="number" min={0} max={36} value={gapPt} onChange={(e) => setGapPt(Math.max(0, Number(e.target.value) || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Page range (e.g. 1-20, 25)</label>
              <input type="text" value={rangeText} onChange={(e) => setRangeText(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Reading Order</label>
              <select value={order} onChange={(e) => setOrder(e.target.value as 'ltr' | 'rtl')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="ltr">Left to Right</option>
                <option value="rtl">Right to Left</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={borders} onChange={(e) => setBorders(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Draw crisp hairline border around each miniature page
          </label>

          {error && <ErrBox msg={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleGenerate} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Build Micro PDF
            </button>
            <button type="button" onClick={() => { setFile(null); setThumbs([]); setOutput(null); setError(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>

      {output && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Ready: <strong>{output.sheets}</strong> {paper.toUpperCase()} sheet{output.sheets === 1 ? '' : 's'} · <span className="font-mono">{formatBytes(output.blob.size)}</span>
          </p>
          <button type="button" onClick={() => downloadBlob(output.blob, `${sanitizeBaseName(file.name)}-micro-${capacity}up.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download Micro PDF
          </button>
        </div>
      )}
    </div>
  );
}

// 2. PDF BOOKLET MAKER (TRUE SADDLE-STITCH IMPOSITION)
export function PdfBookletMakerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [paper, setPaper] = useState<'a4' | 'a3' | 'letter'>('a4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ blob: Blob; sheets: number } | null>(null);

  const handleBuild = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const src = await PDFDocument.load(await readFileBytes(file));
      const n = src.getPageCount();
      const totalSlots = Math.ceil(n / 4) * 4;
      const out = await PDFDocument.create();
      const embedded = await out.embedPages(src.getPages());

      // Landscape sheet holds two half-pages side by side
      const [baseW, baseH] = PAPER_SIZES_PT[paper];
      const sw = baseH;
      const sh = baseW;
      const halfW = sw / 2;

      const drawSlot = (sheet: ReturnType<typeof out.addPage>, pageIdx: number, rightSide: boolean) => {
        if (pageIdx < 0 || pageIdx >= n) return;
        const emb = embedded[pageIdx];
        const scale = Math.min((halfW - 18) / emb.width, (sh - 24) / emb.height);
        const dw = emb.width * scale;
        const dh = emb.height * scale;
        const ox = rightSide ? halfW : 0;
        sheet.drawPage(emb, {
          x: ox + (halfW - dw) / 2,
          y: (sh - dh) / 2,
          width: dw,
          height: dh,
        });
      };

      const pairs = totalSlots / 2;
      for (let i = 0; i < pairs; i++) {
        const sheet = out.addPage([sw, sh]);
        const isFront = i % 2 === 0;
        const left = isFront ? totalSlots - 1 - i : i;
        const right = isFront ? i : totalSlots - 1 - i;
        drawSlot(sheet, left, false);
        drawSlot(sheet, right, true);
      }

      const bytes = await out.save({ useObjectStreams: true });
      setOutput({ blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), sheets: pairs / 2 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create booklet PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to arrange as a foldable booklet" formatsLabel="Prints double-sided (flip on short edge), fold in half to read in order" onFiles={(fs) => { setFile(fs[0]); setOutput(null); setError(null); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="text-sm text-slate-600 dark:text-slate-400">Loaded: <strong className="text-slate-900 dark:text-white">{file.name}</strong></div>
      <div className="max-w-xs">
        <label className="block text-xs font-medium mb-1">Sheet Paper Size (Landscape)</label>
        <select value={paper} onChange={(e) => setPaper(e.target.value as typeof paper)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value="a4">A4 Landscape (folds into A5)</option>
          <option value="a3">A3 Landscape (folds into A4)</option>
          <option value="letter">US Letter Landscape</option>
        </select>
      </div>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleBuild} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Create Booklet PDF
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-600 dark:text-slate-400">Print double-sided (<strong>flip on short edge</strong>) on {output.sheets} physical sheet{output.sheets === 1 ? '' : 's'}, stack, and fold down the center.</p>
          <button type="button" onClick={() => downloadBlob(output.blob, `${sanitizeBaseName(file.name)}-booklet.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download Booklet PDF ({formatBytes(output.blob.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 3. PDF POSTER / TILED PRINTING
export function PdfPosterTool() {
  const [file, setFile] = useState<File | null>(null);
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(2);
  const [pageIdx, setPageIdx] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleBuild = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      const task = pdfjs.getDocument({ data: await readFileBytes(file) });
      const pdf = await task.promise;
      const pNum = Math.min(Math.max(1, pageIdx), pdf.numPages);
      const page = await pdf.getPage(pNum);
      const vp = page.getViewport({ scale: 2.2 });
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = Math.round(vp.width);
      fullCanvas.height = Math.round(vp.height);
      const ctx = fullCanvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas: fullCanvas } as never).promise;
      await task.destroy();

      const { PDFDocument } = await import('pdf-lib');
      const out = await PDFDocument.create();
      const tileW = fullCanvas.width / cols;
      const tileH = fullCanvas.height / rows;
      const a4W = 595.28;
      const a4H = 841.89;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tile = document.createElement('canvas');
          tile.width = Math.round(tileW);
          tile.height = Math.round(tileH);
          tile.getContext('2d')!.drawImage(fullCanvas, c * tileW, r * tileH, tileW, tileH, 0, 0, tile.width, tile.height);
          const blob = await new Promise<Blob>((resolve, reject) =>
            tile.toBlob((b) => (b ? resolve(b) : reject(new Error('Tile failed'))), 'image/jpeg', 0.92)
          );
          const emb = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          const p = out.addPage([a4W, a4H]);
          const scale = Math.min((a4W - 32) / emb.width, (a4H - 32) / emb.height);
          const dw = emb.width * scale;
          const dh = emb.height * scale;
          p.drawImage(emb, { x: (a4W - dw) / 2, y: (a4H - dh) / 2, width: dw, height: dh });
        }
      }
      const bytes = await out.save({ useObjectStreams: true });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate poster tiles.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF page to tile across multiple A4 sheets" formatsLabel="Creates a large printable poster grid" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;
  }

  return (
    <div className="space-y-5 max-w-xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><label className="block text-xs font-medium mb-1">Source Page #</label><input type="number" min={1} value={pageIdx} onChange={(e) => setPageIdx(Math.max(1, Number(e.target.value) || 1))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Grid Columns</label><input type="number" min={1} max={6} value={cols} onChange={(e) => setCols(Math.max(1, Math.min(6, Number(e.target.value) || 2)))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Grid Rows</label><input type="number" min={1} max={6} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(6, Number(e.target.value) || 2)))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
      </div>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleBuild} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Generate {cols * rows} Poster Sheets
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-poster-${cols}x${rows}.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Poster PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 4. DUPLICATE PDF PAGES & COPIES PER SHEET
export function PdfDuplicatePagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [copies, setCopies] = useState(2);
  const [mode, setMode] = useState<'repeat' | 'same-sheet'>('repeat');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const src = await PDFDocument.load(await readFileBytes(file));
      const out = await PDFDocument.create();
      const srcPages = src.getPages();

      if (mode === 'repeat') {
        for (let i = 0; i < srcPages.length; i++) {
          for (let c = 0; c < copies; c++) {
            const [p] = await out.copyPages(src, [i]);
            out.addPage(p);
          }
        }
      } else {
        const g = gridForCount(copies === 3 ? 4 : copies);
        const embedded = await out.embedPages(srcPages);
        const a4W = 595.28;
        const a4H = 841.89;
        const margin = 16;
        const gap = 10;
        const cw = (a4W - margin * 2 - gap * (g.cols - 1)) / g.cols;
        const ch = (a4H - margin * 2 - gap * (g.rows - 1)) / g.rows;
        embedded.forEach((emb) => {
          const sheet = out.addPage([a4W, a4H]);
          for (let k = 0; k < Math.min(copies, g.cols * g.rows); k++) {
            const r = Math.floor(k / g.cols);
            const c = k % g.cols;
            const scale = Math.min(cw / emb.width, ch / emb.height);
            const dw = emb.width * scale;
            const dh = emb.height * scale;
            sheet.drawPage(emb, {
              x: margin + c * (cw + gap) + (cw - dw) / 2,
              y: a4H - margin - (r + 1) * ch - r * gap + (ch - dh) / 2,
              width: dw,
              height: dh,
            });
          }
        });
      }
      const bytes = await out.save({ useObjectStreams: true });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to duplicate pages.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to duplicate pages or place multiple copies per sheet" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;
  }

  return (
    <div className="space-y-5 max-w-xl">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setMode('repeat')} className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${mode === 'repeat' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Repeat Sequential Pages</button>
        <button type="button" onClick={() => setMode('same-sheet')} className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${mode === 'same-sheet' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Multiple Copies on One A4</button>
      </div>
      <div>
        <label className="block text-xs font-medium mb-1">Copies per original page</label>
        <select value={copies} onChange={(e) => setCopies(Number(e.target.value))} className="w-40 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          {[2, 4, 6, 8, 9].map((n) => <option key={n} value={n}>{n} copies</option>)}
        </select>
      </div>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Generate PDF
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-copies.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 5. ADD HEADERS & FOOTERS
export function PdfHeadersFootersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [headerLeft, setHeaderLeft] = useState('');
  const [headerRight, setHeaderRight] = useState('');
  const [footerLeft, setFooterLeft] = useState('FileSaathi Document');
  const [footerRight, setFooterRight] = useState('Page {page} of {total}');
  const [fontSize, setFontSize] = useState(9);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleApply = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.load(await readFileBytes(file));
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      const total = pages.length;
      const fmt = (tpl: string, idx: number) =>
        tpl.replace(/\{page\}/g, String(idx + 1)).replace(/\{total\}/g, String(total));

      pages.forEach((p, idx) => {
        const { width, height } = p.getSize();
        const pad = 24;
        const col = rgb(0.32, 0.36, 0.42);
        if (headerLeft) p.drawText(fmt(headerLeft, idx), { x: pad, y: height - pad, size: fontSize, font, color: col });
        if (headerRight) {
          const t = fmt(headerRight, idx);
          p.drawText(t, { x: width - pad - font.widthOfTextAtSize(t, fontSize), y: height - pad, size: fontSize, font, color: col });
        }
        if (footerLeft) p.drawText(fmt(footerLeft, idx), { x: pad, y: 18, size: fontSize, font, color: col });
        if (footerRight) {
          const t = fmt(footerRight, idx);
          p.drawText(t, { x: width - pad - font.widthOfTextAtSize(t, fontSize), y: 18, size: fontSize, font, color: col });
        }
      });

      const bytes = await doc.save({ useObjectStreams: true });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to apply headers/footers.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to add custom headers and footers" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium mb-1">Header Left</label><input type="text" value={headerLeft} onChange={(e) => setHeaderLeft(e.target.value)} placeholder="e.g. Semester Notes" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Header Right</label><input type="text" value={headerRight} onChange={(e) => setHeaderRight(e.target.value)} placeholder="e.g. 2027" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Footer Left</label><input type="text" value={footerLeft} onChange={(e) => setFooterLeft(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Footer Right</label><input type="text" value={footerRight} onChange={(e) => setFooterRight(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      </div>
      <div className="w-36">
        <label className="block text-xs font-medium mb-1">Font size (pt)</label>
        <input type="number" min={6} max={18} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 9)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" />
      </div>
      <p className="text-xs text-slate-500">Use <span className="font-mono">{'{page}'}</span> and <span className="font-mono">{'{total}'}</span> for automatic numbering.</p>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleApply} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Apply Headers & Footers
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-headers-footers.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 6. PDF COLOR CONVERTER (GRAYSCALE / B&W / INVERT)
export function PdfColorConverterTool({ defaultMode = 'grayscale' }: { defaultMode?: 'grayscale' | 'bw' | 'invert' }) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'grayscale' | 'bw' | 'invert'>(defaultMode);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  useEffect(() => setMode(defaultMode), [defaultMode]);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setOutput(null);
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      const task = pdfjs.getDocument({ data: await readFileBytes(file) });
      const pdf = await task.promise;
      const { PDFDocument } = await import('pdf-lib');
      const out = await PDFDocument.create();

      for (let p = 1; p <= pdf.numPages; p++) {
        setProgress(`Converting page ${p} of ${pdf.numPages}…`);
        const page = await pdf.getPage(p);
        const vp1 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: 1.6 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas } as never).promise;

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (mode === 'grayscale') {
            const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            d[i] = d[i + 1] = d[i + 2] = g;
          } else if (mode === 'bw') {
            const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const v = g < 165 ? 0 : 255;
            d[i] = d[i + 1] = d[i + 2] = v;
          } else {
            d[i] = 255 - d[i];
            d[i + 1] = 255 - d[i + 1];
            d[i + 2] = 255 - d[i + 2];
          }
        }
        ctx.putImageData(imgData, 0, 0);

        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode error'))), 'image/jpeg', 0.85)
        );
        const emb = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        out.addPage([vp1.width, vp1.height]).drawImage(emb, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      }
      await task.destroy();
      const bytes = await out.save({ useObjectStreams: true });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF color conversion failed.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to convert page colors" formatsLabel="Grayscale, Black & White (ink saver), or Inverted Dark Mode" onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;

  return (
    <div className="space-y-5 max-w-xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([['grayscale', 'Grayscale'], ['bw', 'High-Contrast B&W'], ['invert', 'Invert Colors']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setMode(id)} className={`h-10 rounded-lg border text-xs font-medium cursor-pointer ${mode === id ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>{label}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500">Note: Pages are re-rendered as filtered images, so selectable text becomes flattened.</p>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? progress || 'Converting…' : 'Convert PDF'}
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={file.size} processedSize={output.size} />
          <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-${mode}.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Download Converted PDF
          </button>
        </div>
      )}
    </div>
  );
}

// 7. PDF METADATA EDITOR
export function PdfMetadataEditorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subject, setSubject] = useState('');
  const [keywords, setKeywords] = useState('');
  const [creator, setCreator] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (files: File[]) => {
    setError(null);
    try {
      const f = files[0];
      const info = await inspectPdfMetadata(f);
      setFile(f);
      setTitle(info.title === 'Not specified' ? '' : info.title);
      setAuthor(info.author === 'Not specified' ? '' : info.author);
      setSubject(info.subject === 'Not specified' ? '' : info.subject);
      setKeywords(info.keywords === 'Not specified' ? '' : info.keywords);
      setCreator(info.creator === 'Not specified' ? '' : info.creator);
    } catch {
      setError('Could not read metadata from this PDF.');
    }
  };

  const handleSave = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.load(await readFileBytes(file));
      doc.setTitle(title);
      doc.setAuthor(author);
      doc.setSubject(subject);
      doc.setKeywords(keywords.split(',').map((k) => k.trim()).filter(Boolean));
      doc.setCreator(creator);
      doc.setModificationDate(new Date());
      const bytes = await doc.save({ useObjectStreams: true });
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(file.name)}-metadata.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save metadata.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to edit its metadata properties" onFiles={onFile} />
        {error && <ErrBox msg={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-xl">
      <div><label className="block text-xs font-medium mb-1">Title</label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      <div><label className="block text-xs font-medium mb-1">Author</label><input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      <div><label className="block text-xs font-medium mb-1">Subject</label><input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      <div><label className="block text-xs font-medium mb-1">Keywords (comma-separated)</label><input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      <div><label className="block text-xs font-medium mb-1">Creator Application</label><input type="text" value={creator} onChange={(e) => setCreator(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSave} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} <Download className="w-4 h-4" /> Save & Download PDF
        </button>
        <button type="button" onClick={() => setFile(null)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 8. PDF CROP MARGINS & BACKGROUND COLOR
export function PdfCropAndMarginTool({ mode = 'crop' }: { mode?: 'crop' | 'background' }) {
  const [file, setFile] = useState<File | null>(null);
  const [top, setTop] = useState(24);
  const [bottom, setBottom] = useState(24);
  const [left, setLeft] = useState(24);
  const [right, setRight] = useState(24);
  const [opMode, setOpMode] = useState<'trim' | 'add'>('trim');
  const [bgHex, setBgHex] = useState('#FFFBEB');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { PDFDocument, rgb } = await import('pdf-lib');
      const src = await PDFDocument.load(await readFileBytes(file));
      if (mode === 'crop') {
        if (opMode === 'trim') {
          src.getPages().forEach((p) => {
            const { width, height } = p.getSize();
            const nw = Math.max(40, width - left - right);
            const nh = Math.max(40, height - top - bottom);
            p.setCropBox(left, bottom, nw, nh);
            p.setMediaBox(left, bottom, nw, nh);
          });
          const bytes = await src.save({ useObjectStreams: true });
          setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
        } else {
          const out = await PDFDocument.create();
          const embs = await out.embedPages(src.getPages());
          embs.forEach((emb) => {
            const page = out.addPage([emb.width + left + right, emb.height + top + bottom]);
            page.drawPage(emb, { x: left, y: bottom, width: emb.width, height: emb.height });
          });
          const bytes = await out.save({ useObjectStreams: true });
          setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
        }
      } else {
        const out = await PDFDocument.create();
        const embs = await out.embedPages(src.getPages());
        const c = rgbFromHex(bgHex);
        embs.forEach((emb) => {
          const page = out.addPage([emb.width, emb.height]);
          page.drawRectangle({ x: 0, y: 0, width: emb.width, height: emb.height, color: rgb(c.r, c.g, c.b) });
          page.drawPage(emb, { x: 0, y: 0, width: emb.width, height: emb.height });
        });
        const bytes = await out.save({ useObjectStreams: true });
        setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to modify PDF pages.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title={mode === 'crop' ? 'Drop a PDF to crop or expand margins' : 'Drop a PDF to apply a background tint'} onFiles={(fs) => { setFile(fs[0]); setOutput(null); }} />;

  return (
    <div className="space-y-5 max-w-xl">
      {mode === 'crop' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpMode('trim')} className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${opMode === 'trim' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Trim Margins (Crop)</button>
            <button type="button" onClick={() => setOpMode('add')} className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${opMode === 'add' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Add White Margin</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label className="block text-xs mb-1">Top (pt)</label><input type="number" min={0} max={200} value={top} onChange={(e) => setTop(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
            <div><label className="block text-xs mb-1">Bottom (pt)</label><input type="number" min={0} max={200} value={bottom} onChange={(e) => setBottom(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
            <div><label className="block text-xs mb-1">Left (pt)</label><input type="number" min={0} max={200} value={left} onChange={(e) => setLeft(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
            <div><label className="block text-xs mb-1">Right (pt)</label><input type="number" min={0} max={200} value={right} onChange={(e) => setRight(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium">Background Tint Color:</label>
            <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="w-10 h-9 rounded border border-slate-300 cursor-pointer" />
            <span className="font-mono text-xs">{bgHex}</span>
          </div>
          <p className="text-xs text-slate-500">Works best on PDFs with transparent page backgrounds (text-based PDFs).</p>
        </div>
      )}
      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleRun} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Apply Changes
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-${mode}.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 9. REMOVE BLANK PDF PAGES
export function RemoveBlankPdfPagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [threshold, setThreshold] = useState(99.4);
  const [pages, setPages] = useState<Array<{ pageNumber: number; whitePct: number; dataUrl: string; remove: boolean }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyze = async (files: File[]) => {
    setError(null);
    setBusy(true);
    try {
      const f = files[0];
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      const task = pdfjs.getDocument({ data: await readFileBytes(f) });
      const pdf = await task.promise;
      const list = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 0.35 });
        const c = document.createElement('canvas');
        c.width = Math.max(10, Math.round(vp.width));
        c.height = Math.max(10, Math.round(vp.height));
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: c } as never).promise;
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let whitePx = 0;
        const totalPx = c.width * c.height;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246) whitePx++;
        }
        const whitePct = (whitePx / totalPx) * 100;
        list.push({
          pageNumber: p,
          whitePct,
          dataUrl: c.toDataURL('image/jpeg', 0.7),
          remove: whitePct >= threshold,
        });
      }
      await task.destroy();
      setFile(f);
      setPages(list);
    } catch {
      setError('Could not scan this PDF for blank pages.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setPages((prev) => prev.map((p) => ({ ...p, remove: p.whitePct >= threshold })));
  }, [threshold]);

  const handleSave = async () => {
    if (!file) return;
    const keep = pages.filter((p) => !p.remove).map((p) => p.pageNumber - 1);
    if (keep.length === 0) { setError('At least one page must remain.'); return; }
    const { PDFDocument } = await import('pdf-lib');
    const src = await PDFDocument.load(await readFileBytes(file));
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, keep);
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save({ useObjectStreams: true });
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(file.name)}-no-blank.pdf`);
  };

  if (busy) {
    return <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin text-blue-700" /> Scanning pages for blank content…</div>;
  }

  if (!file) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to detect and remove blank pages" onFiles={analyze} />
        {error && <ErrBox msg={error} />}
      </div>
    );
  }

  const removeCount = pages.filter((p) => p.remove).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-[240px] max-w-md">
          <label className="flex justify-between text-xs font-medium mb-1"><span>Blank whiteness threshold</span><span className="font-mono">{threshold.toFixed(1)}%</span></label>
          <input type="range" min={95} max={99.9} step={0.1} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="w-full accent-blue-700" />
        </div>
        <span className="text-sm font-mono tabular-nums">{removeCount} of {pages.length} marked for removal</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
        {pages.map((p) => (
          <button
            key={p.pageNumber}
            type="button"
            onClick={() => setPages((prev) => prev.map((x) => x.pageNumber === p.pageNumber ? { ...x, remove: !x.remove } : x))}
            className={`rounded-lg border p-2 text-left cursor-pointer ${p.remove ? 'border-red-500 bg-red-50 dark:bg-red-950/30' : 'border-slate-200 dark:border-slate-800'}`}
          >
            <img src={p.dataUrl} alt={`Page ${p.pageNumber}`} className={`w-full aspect-[3/4] object-contain bg-white rounded ${p.remove ? 'opacity-40' : ''}`} />
            <div className="mt-1.5 flex justify-between text-[11px] font-mono">
              <span>P{p.pageNumber}</span>
              <span className={p.remove ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-slate-500'}>{p.whitePct.toFixed(1)}%</span>
            </div>
          </button>
        ))}
      </div>

      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSave} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Save PDF Without {removeCount} Blank Page{removeCount === 1 ? '' : 's'}
        </button>
        <button type="button" onClick={() => { setFile(null); setPages([]); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 10. COMPARE TWO PDF FILES
export function ComparePdfTool() {
  const [textA, setTextA] = useState<string[] | null>(null);
  const [textB, setTextB] = useState<string[] | null>(null);
  const [nameA, setNameA] = useState('');
  const [nameB, setNameB] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadSide = async (files: File[], side: 'A' | 'B') => {
    setError(null);
    try {
      const pages = await extractPdfText(files[0]);
      const lines = pages.map((p) => `[Page ${p.pageNumber}] ${p.text}`);
      if (side === 'A') { setTextA(lines); setNameA(files[0].name); }
      else { setTextB(lines); setNameB(files[0].name); }
    } catch {
      setError('Could not read one of the PDF files.');
    }
  };

  const maxLen = Math.max(textA?.length || 0, textB?.length || 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FileDropzone compact accept="application/pdf,.pdf" title={nameA ? `Original: ${nameA}` : 'Upload First PDF (Original)'} onFiles={(fs) => loadSide(fs, 'A')} />
        <FileDropzone compact accept="application/pdf,.pdf" title={nameB ? `Modified: ${nameB}` : 'Upload Second PDF (Modified)'} onFiles={(fs) => loadSide(fs, 'B')} />
      </div>
      {error && <ErrBox msg={error} />}

      {textA && textB && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden text-xs">
          {Array.from({ length: maxLen }, (_, i) => {
            const a = textA[i] || '';
            const b = textB[i] || '';
            const same = a === b;
            return (
              <div key={i} className={`grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 ${same ? '' : 'bg-amber-50/70 dark:bg-amber-950/25'}`}>
                <div>
                  <div className="font-mono font-semibold text-slate-500 mb-1">Original · Page {i + 1} {!same && '· Changed'}</div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{a || '— (Page absent)'}</p>
                </div>
                <div>
                  <div className="font-mono font-semibold text-slate-500 mb-1">Modified · Page {i + 1} {!same && '· Changed'}</div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{b || '— (Page absent)'}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// 11. PDF SIGNER & ANNOTATOR (DRAW OR UPLOAD SIGNATURE)
export function PdfSignerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [targetPage, setTargetPage] = useState(1);
  const [posX, setPosX] = useState(65);
  const [posY, setPosY] = useState(12);
  const [sigWidthPt, setSigWidthPt] = useState(130);
  const [noteText, setNoteText] = useState('');
  const [inkColor, setInkColor] = useState('#1E3A8A');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const onFile = async (files: File[]) => {
    setError(null);
    setOutput(null);
    try {
      const f = files[0];
      const count = await getPdfPageCount(f);
      setFile(f);
      setPageCount(count);
      setTargetPage(count);
    } catch {
      setError('Could not load PDF.');
    }
  };

  const clearPad = () => {
    const c = padRef.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
  };

  const handleSign = async () => {
    if (!file || !padRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const pad = padRef.current;
      const sigBlob = await new Promise<Blob>((resolve, reject) =>
        pad.toBlob((b) => (b ? resolve(b) : reject(new Error('Draw a signature first.'))), 'image/png')
      );
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.load(await readFileBytes(file));
      const pIdx = Math.min(Math.max(0, targetPage - 1), doc.getPageCount() - 1);
      const page = doc.getPage(pIdx);
      const { width, height } = page.getSize();
      const png = await doc.embedPng(new Uint8Array(await sigBlob.arrayBuffer()));
      const sh = (png.height / png.width) * sigWidthPt;
      const x = (posX / 100) * (width - sigWidthPt);
      const y = (posY / 100) * (height - sh);
      page.drawImage(png, { x, y, width: sigWidthPt, height: sh });

      if (noteText.trim()) {
        const font = await doc.embedFont(StandardFonts.Helvetica);
        page.drawText(noteText.trim(), { x, y: Math.max(8, y - 12), size: 9, font, color: rgb(0.2, 0.25, 0.35) });
      }
      const bytes = await doc.save({ useObjectStreams: true });
      setOutput(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign PDF.');
    } finally {
      setBusy(false);
    }
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = padRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
    drawingRef.current = true;
    c.setPointerCapture(e.pointerId);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !padRef.current) return;
    const c = padRef.current;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d')!;
    ctx.lineTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
    ctx.stroke();
  };

  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF to sign or stamp a note" onFiles={onFile} />;

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-medium flex items-center gap-1.5"><PenTool className="w-3.5 h-3.5" /> Draw your signature below</label>
          <div className="flex items-center gap-2">
            <input type="color" value={inkColor} onChange={(e) => setInkColor(e.target.value)} className="w-7 h-7 rounded border border-slate-300 cursor-pointer" />
            <button type="button" onClick={clearPad} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"><Trash2 className="w-3 h-3" /> Clear</button>
          </div>
        </div>
        <canvas
          ref={padRef}
          width={520}
          height={150}
          onPointerDown={startDraw}
          onPointerMove={moveDraw}
          onPointerUp={() => { drawingRef.current = false; }}
          className="w-full h-36 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white touch-none cursor-crosshair"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className="block text-xs font-medium mb-1">Page (1–{pageCount})</label><input type="number" min={1} max={pageCount} value={targetPage} onChange={(e) => setTargetPage(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Width (pt)</label><input type="number" min={40} max={320} value={sigWidthPt} onChange={(e) => setSigWidthPt(Number(e.target.value) || 130)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs font-medium mb-1">Right ↔ ({posX}%)</label><input type="range" min={0} max={100} value={posX} onChange={(e) => setPosX(Number(e.target.value))} className="w-full mt-2 accent-blue-700" /></div>
        <div><label className="block text-xs font-medium mb-1">Height ↕ ({posY}%)</label><input type="range" min={0} max={100} value={posY} onChange={(e) => setPosY(Number(e.target.value))} className="w-full mt-2 accent-blue-700" /></div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Optional caption / date below signature</label>
        <input type="text" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={`e.g. Signed ${new Date().toLocaleDateString()}`} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
      </div>

      {error && <ErrBox msg={error} />}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSign} disabled={busy} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Stamp Signature on PDF
        </button>
        <button type="button" onClick={() => { setFile(null); setOutput(null); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
      </div>
      {output && (
        <button type="button" onClick={() => downloadBlob(output, `${sanitizeBaseName(file.name)}-signed.pdf`)} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Signed PDF ({formatBytes(output.size)})
        </button>
      )}
    </div>
  );
}

// 12. PDF EXTRACT TABLES (POSITIONAL TEXT HEURISTIC)
export function PdfExtractTablesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<string[][]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runExtract = async (files: File[]) => {
    setError(null);
    setBusy(true);
    try {
      const f = files[0];
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      const task = pdfjs.getDocument({ data: await readFileBytes(f) });
      const pdf = await task.promise;
      const extracted: string[][] = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const lines = new Map<number, Array<{ x: number; text: string }>>();
        content.items.forEach((it) => {
          if (!('str' in it) || !it.str.trim()) return;
          const yKey = Math.round(it.transform[5] / 4) * 4;
          const x = it.transform[4];
          const arr = lines.get(yKey) || [];
          arr.push({ x, text: it.str.trim() });
          lines.set(yKey, arr);
        });
        const sortedY = Array.from(lines.keys()).sort((a, b) => b - a);
        sortedY.forEach((y) => {
          const items = lines.get(y)!.sort((a, b) => a.x - b.x);
          extracted.push(items.map((x) => x.text));
        });
      }
      await task.destroy();
      setFile(f);
      setRows(extracted);
    } catch {
      setError('Could not extract table rows from this PDF.');
    } finally {
      setBusy(false);
    }
  };

  const toCsv = () => rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');

  if (busy) return <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin text-blue-700" /> Detecting row and column positions…</div>;
  if (!file) return <FileDropzone accept="application/pdf,.pdf" title="Drop a PDF containing tables" formatsLabel="Groups text items by visual row & column alignment" onFiles={runExtract} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">Extracted {rows.length} visual rows from {file.name}. Verify complex merged cells before use.</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { navigator.clipboard.writeText(toCsv()); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy CSV'}
          </button>
          <button type="button" onClick={() => downloadText(toCsv(), `${sanitizeBaseName(file.name)}-tables.csv`, 'text/csv;charset=utf-8')} className="h-8 px-3 rounded bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Download CSV
          </button>
          <button type="button" onClick={() => { setFile(null); setRows([]); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Reset</button>
        </div>
      </div>

      {error && <ErrBox msg={error} />}
      <div className="max-h-80 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg">
        <table className="w-full text-xs font-mono">
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.slice(0, 120).map((r, i) => (
              <tr key={i}>{r.map((c, j) => <td key={j} className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-100 dark:border-slate-800 last:border-r-0">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
