import { AlertCircle, CheckCircle2, Download, Loader2, Plus, Printer, Trash2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { downloadBlob, formatBytes, formatKB, sanitizeBaseName } from '../../lib/format';
import {
  canvasToBlob,
  composePassportPhotoSheet,
  compressToExactSize,
  enhanceSignatureCanvas,
  loadImageFile,
  type ExactSizeResult,
  type LoadedImage,
} from '../../lib/imageEngine';
import { FileComparisonBar } from '../tool/FileComparisonBar';
import { FileDropzone } from '../tool/FileDropzone';

function useImg() {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = async (files: File[]) => {
    setError(null);
    try {
      const next = await loadImageFile(files[0]);
      setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return next; });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to read image.');
    }
  };
  const reset = () => {
    setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return null; });
    setError(null);
  };
  useEffect(() => () => { setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return null; }); }, []);
  return { loaded, error, load, reset, setError };
}

// 1. PASSPORT PHOTO MAKER
const PASSPORT_PRESETS = [
  { id: '35x45', label: '35 × 45 mm (India / UK / EU)', wMm: 35, hMm: 45, wPx: 413, hPx: 531 },
  { id: '2x2in', label: '2 × 2 in / 51 × 51 mm (US / Visa)', wMm: 50.8, hMm: 50.8, wPx: 600, hPx: 600 },
  { id: '3.5x4.5-200', label: '200 DPI Form Photo (276 × 354 px)', wMm: 35, hMm: 45, wPx: 276, hPx: 354 },
  { id: 'custom', label: 'Custom Pixel Dimensions', wMm: 35, hMm: 45, wPx: 400, hPx: 500 },
];

export function PassportPhotoTool() {
  const { loaded, error, load, reset, setError } = useImg();
  const [preset, setPreset] = useState('35x45');
  const [outW, setOutW] = useState(413);
  const [outH, setOutH] = useState(531);
  const [zoom, setZoom] = useState(1);
  const [offsetY, setOffsetY] = useState(0);
  const [offsetX, setOffsetX] = useState(0);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [maxKb, setMaxKb] = useState('50');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; url: string; note: string; width: number; height: number } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const applyPreset = (id: string) => {
    setPreset(id);
    const p = PASSPORT_PRESETS.find((x) => x.id === id);
    if (p && id !== 'custom') {
      setOutW(p.wPx);
      setOutH(p.hPx);
    }
  };

  const buildCanvas = (): HTMLCanvasElement | null => {
    if (!loaded) return null;
    const c = document.createElement('canvas');
    c.width = Math.max(80, outW);
    c.height = Math.max(80, outH);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, c.width, c.height);

    const targetRatio = c.width / c.height;
    const srcRatio = loaded.width / loaded.height;
    let sw = loaded.width;
    let sh = loaded.height;
    if (srcRatio > targetRatio) {
      sw = loaded.height * targetRatio;
    } else {
      sh = loaded.width / targetRatio;
    }
    sw /= zoom;
    sh /= zoom;
    const maxShiftX = (loaded.width - sw) / 2;
    const maxShiftY = (loaded.height - sh) / 2;
    const sx = (loaded.width - sw) / 2 + (offsetX / 100) * maxShiftX;
    const sy = (loaded.height - sh) / 2 + (offsetY / 100) * maxShiftY;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  };

  const handleGenerate = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const c = buildCanvas()!;
      const kb = Number(maxKb);
      let blob: Blob;
      let note = `Exported at exact ${c.width}×${c.height} px.`;
      if (Number.isFinite(kb) && kb > 0) {
        const res = await compressToExactSize(loaded, {
          targetMaxBytes: kb * 1024,
          mime: 'image/jpeg',
          customCanvas: c,
          backgroundColor: bgColor,
          allowDownscale: false,
        });
        blob = res.blob;
        note = res.note;
      } else {
        blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      }
      const url = URL.createObjectURL(blob);
      setResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { blob, url, note, width: c.width, height: c.height }; });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate passport photo.');
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Upload a front-facing portrait photo" formatsLabel="Supports JPG, PNG, WebP · Local processing" onFiles={load} />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Note: Always verify exact pixel dimensions, background color, and file size limits required by your specific portal or authority.
        </p>
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6">
          <div
            className="relative overflow-hidden border-2 border-slate-300 dark:border-slate-600 shadow-sm"
            style={{ width: '210px', aspectRatio: `${outW} / ${outH}`, backgroundColor: bgColor }}
          >
            <img
              src={loaded.objectUrl}
              alt="Passport framing preview"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${zoom}) translate(${-offsetX * 0.25}%, ${-offsetY * 0.25}%)`,
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-[14%] bottom-[22%] border border-dashed border-white/50 rounded-full mx-[18%]" />
          </div>
          <p className="text-xs text-slate-500 mt-3 font-mono tabular-nums">Output: {outW} × {outH} px</p>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div>
            <label htmlFor="pp-preset" className="block text-xs font-medium mb-1">Size Preset</label>
            <select id="pp-preset" value={preset} onChange={(e) => applyPreset(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              {PASSPORT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pp-w" className="block text-xs font-medium mb-1">Width (px)</label>
              <input id="pp-w" type="number" value={outW} onChange={(e) => { setPreset('custom'); setOutW(Math.max(80, Number(e.target.value) || 80)); }} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label htmlFor="pp-h" className="block text-xs font-medium mb-1">Height (px)</label>
              <input id="pp-h" type="number" value={outH} onChange={(e) => { setPreset('custom'); setOutH(Math.max(80, Number(e.target.value) || 80)); }} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label htmlFor="pp-kb" className="block text-xs font-medium mb-1">Max KB (opt.)</label>
              <input id="pp-kb" type="number" min={5} max={2000} value={maxKb} onChange={(e) => setMaxKb(e.target.value)} placeholder="No limit" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="flex justify-between text-xs mb-1"><span>Zoom</span><span className="font-mono">{zoom.toFixed(2)}×</span></label>
              <input type="range" min={1} max={2.5} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-blue-700" />
            </div>
            <div>
              <label className="flex justify-between text-xs mb-1"><span>Horizontal</span><span className="font-mono">{offsetX}%</span></label>
              <input type="range" min={-100} max={100} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-blue-700" />
            </div>
            <div>
              <label className="flex justify-between text-xs mb-1"><span>Vertical</span><span className="font-mono">{offsetY}%</span></label>
              <input type="range" min={-100} max={100} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-blue-700" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="pp-bg" className="text-xs font-medium">Canvas Background:</label>
            <input id="pp-bg" type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-9 h-8 rounded border border-slate-300 cursor-pointer" />
            <span className="text-xs font-mono text-slate-500">{bgColor}</span>
          </div>

          {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleGenerate} disabled={busy} className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Create Passport Photo
            </button>
            <button type="button" onClick={() => { if (result) URL.revokeObjectURL(result.url); setResult(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={loaded.file.size} processedSize={result.blob.size} originalDims={`${loaded.width}×${loaded.height}`} processedDims={`${result.width}×${result.height}`} />
          <p className="text-xs text-slate-600 dark:text-slate-400">{result.note}</p>
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, `${sanitizeBaseName(loaded.file.name)}-passport-${result.width}x${result.height}.jpg`)}
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download Passport Photo ({formatKB(result.blob.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 2. MULTIPLE PHOTOS ON ONE SHEET
export function MultiPhotoSheetTool() {
  const { loaded, error, load, reset, setError } = useImg();
  const [sheetPreset, setSheetPreset] = useState<'4x6' | 'a4'>('4x6');
  const [copies, setCopies] = useState(8);
  const [photoWmm, setPhotoWmm] = useState(35);
  const [photoHmm, setPhotoHmm] = useState(45);
  const [gapMm, setGapMm] = useState(3);
  const [cutLines, setCutLines] = useState(true);
  const [preview, setPreview] = useState<{ url: string; maxCapacity: number; rendered: number; w: number; h: number } | null>(null);

  useEffect(() => {
    if (!loaded) return;
    const { canvas, maxCapacity, renderedCopies } = composePassportPhotoSheet(loaded, {
      sheetPreset,
      dpi: 150,
      photoWidthMm: photoWmm,
      photoHeightMm: photoHmm,
      copies,
      gapMm,
      showCutLines: cutLines,
    });
    setPreview({
      url: canvas.toDataURL('image/jpeg', 0.8),
      maxCapacity,
      rendered: renderedCopies,
      w: canvas.width,
      h: canvas.height,
    });
  }, [loaded, sheetPreset, copies, photoWmm, photoHmm, gapMm, cutLines]);

  const handleDownload = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const { canvas } = composePassportPhotoSheet(loaded, {
        sheetPreset,
        dpi: 300,
        photoWidthMm: photoWmm,
        photoHeightMm: photoHmm,
        copies,
        gapMm,
        showCutLines: cutLines,
      });
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
      downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-sheet-${sheetPreset}.jpg`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate print sheet.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Upload your cropped passport photo" formatsLabel="Exports print-ready 300 DPI JPG sheet" onFiles={load} />
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center justify-center">
          {preview && (
            <>
              <img src={preview.url} alt="Printable photo sheet preview" className="max-w-full max-h-[420px] shadow-md bg-white" />
              <p className="text-xs text-slate-500 mt-3 font-mono tabular-nums">
                Showing {preview.rendered} photos (max {preview.maxCapacity} fit on {sheetPreset.toUpperCase()})
              </p>
            </>
          )}
        </div>
        <div className="lg:col-span-5 space-y-4">
          <div>
            <label htmlFor="sh-size" className="block text-xs font-medium mb-1">Sheet Paper Size</label>
            <select id="sh-size" value={sheetPreset} onChange={(e) => setSheetPreset(e.target.value as '4x6' | 'a4')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="4x6">4 × 6 inch Photo Paper</option>
              <option value="a4">A4 Sheet (210 × 297 mm)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sh-pw" className="block text-xs font-medium mb-1">Photo Width (mm)</label>
              <input id="sh-pw" type="number" min={15} max={100} value={photoWmm} onChange={(e) => setPhotoWmm(Number(e.target.value) || 35)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label htmlFor="sh-ph" className="block text-xs font-medium mb-1">Photo Height (mm)</label>
              <input id="sh-ph" type="number" min={15} max={100} value={photoHmm} onChange={(e) => setPhotoHmm(Number(e.target.value) || 45)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sh-c" className="block text-xs font-medium mb-1">Number of Copies</label>
              <input id="sh-c" type="number" min={1} max={36} value={copies} onChange={(e) => setCopies(Number(e.target.value) || 1)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label htmlFor="sh-g" className="block text-xs font-medium mb-1">Spacing (mm)</label>
              <input id="sh-g" type="number" min={1} max={15} value={gapMm} onChange={(e) => setGapMm(Number(e.target.value) || 3)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={cutLines} onChange={(e) => setCutLines(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Show subtle border cut guidelines
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleDownload} className="flex-1 h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              <Download className="w-4 h-4" /> Download 300 DPI Sheet
            </button>
            <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. SIGNATURE & THUMB IMPRESSION RESIZER
export function SignatureResizerTool({ variant = 'signature' }: { variant?: 'signature' | 'thumb' }) {
  const { loaded, error, load, reset, setError } = useImg();
  const [mode, setMode] = useState<'bw' | 'grayscale' | 'ink-blue' | 'original'>(variant === 'thumb' ? 'grayscale' : 'bw');
  const [threshold, setThreshold] = useState(variant === 'thumb' ? 165 : 175);
  const [contrast, setContrast] = useState(40);
  const [autoTrim, setAutoTrim] = useState(true);
  const [targetW, setTargetW] = useState(variant === 'thumb' ? 240 : 300);
  const [targetH, setTargetH] = useState(variant === 'thumb' ? 240 : 100);
  const [maxKb, setMaxKb] = useState(variant === 'thumb' ? 50 : 20);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; note: string; reached: boolean; w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    const c = enhanceSignatureCanvas(loaded, { threshold, contrast, mode, autoTrim, targetWidth: targetW, targetHeight: targetH });
    setPreviewUrl(c.toDataURL('image/jpeg', 0.88));
  }, [loaded, threshold, contrast, mode, autoTrim, targetW, targetH]);

  const handleGenerate = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const c = enhanceSignatureCanvas(loaded, { threshold, contrast, mode, autoTrim, targetWidth: targetW, targetHeight: targetH });
      const res = await compressToExactSize(loaded, {
        targetMaxBytes: maxKb * 1024,
        mime: 'image/jpeg',
        customCanvas: c,
        backgroundColor: '#FFFFFF',
        allowDownscale: false,
      });
      setResult({ blob: res.blob, note: res.note, reached: res.reachedTarget, w: res.width, h: res.height });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to process image.');
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone
          accept="image/*"
          title={variant === 'thumb' ? 'Upload a scanned thumb impression' : 'Upload a photo or scan of your signature'}
          formatsLabel="Supports JPG, PNG, WebP · Auto-cleans paper shadows"
          onFiles={load}
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-6 flex items-center justify-center min-h-[200px]">
            {previewUrl && <img src={previewUrl} alt="Enhanced preview" className="max-w-full max-h-[240px] border border-dashed border-slate-300" />}
          </div>
          <p className="text-xs text-slate-500">Live enhanced preview at {targetW} × {targetH} px on pure white background.</p>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sig-mode" className="block text-xs font-medium mb-1">Ink Enhancement</label>
              <select id="sig-mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="bw">Crisp Black & White</option>
                <option value="ink-blue">Clean Blue Ink</option>
                <option value="grayscale">Soft Grayscale</option>
                <option value="original">Keep Original Colors</option>
              </select>
            </div>
            <div>
              <label htmlFor="sig-kb" className="block text-xs font-medium mb-1">Max File Size (KB)</label>
              <input id="sig-kb" type="number" min={5} max={500} value={maxKb} onChange={(e) => setMaxKb(Math.max(5, Number(e.target.value) || 20))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sig-w" className="block text-xs font-medium mb-1">Width (px)</label>
              <input id="sig-w" type="number" min={60} max={2000} value={targetW} onChange={(e) => setTargetW(Math.max(60, Number(e.target.value) || 200))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label htmlFor="sig-h" className="block text-xs font-medium mb-1">Height (px)</label>
              <input id="sig-h" type="number" min={40} max={2000} value={targetH} onChange={(e) => setTargetH(Math.max(40, Number(e.target.value) || 80))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            </div>
          </div>

          {mode !== 'original' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex justify-between text-xs mb-1"><span>Background Cutoff</span><span className="font-mono">{threshold}</span></label>
                <input type="range" min={80} max={240} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="w-full accent-blue-700" />
              </div>
              <div>
                <label className="flex justify-between text-xs mb-1"><span>Contrast</span><span className="font-mono">{contrast}</span></label>
                <input type="range" min={-20} max={120} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-blue-700" />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={autoTrim} onChange={(e) => setAutoTrim(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Auto-trim excess blank margin around {variant === 'thumb' ? 'impression' : 'signature'}
          </label>

          {error && <p className="text-sm text-red-700">{error}</p>}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleGenerate} disabled={busy} className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Prepare & Compress
            </button>
            <button type="button" onClick={() => { setResult(null); setPreviewUrl(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={loaded.file.size} processedSize={result.blob.size} originalDims={`${loaded.width}×${loaded.height}`} processedDims={`${result.w}×${result.h}`} label={result.reached ? `Within ${maxKb} KB limit` : `Above ${maxKb} KB limit`} />
          <p className="text-xs text-slate-600 dark:text-slate-400">{result.note}</p>
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, `${sanitizeBaseName(loaded.file.name)}-${variant}-${result.w}x${result.h}.jpg`)}
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download ({formatKB(result.blob.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 4. EXACT FILE SIZE COMPRESSOR
export function ExactSizeCompressorTool() {
  const { loaded, error, load, reset, setError } = useImg();
  const [targetKb, setTargetKb] = useState(50);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');
  const [allowDownscale, setAllowDownscale] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(ExactSizeResult & { url: string }) | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const handleRun = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const res = await compressToExactSize(loaded, {
        targetMaxBytes: targetKb * 1024,
        mime: format,
        allowDownscale,
      });
      const url = URL.createObjectURL(res.blob);
      setResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...res, url }; });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Compression failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Upload an image to compress to an exact KB limit" formatsLabel="Supports JPG, PNG, WebP · Iterative binary search compression" onFiles={load} />
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[240px]">
          <img src={result?.url || loaded.objectUrl} alt="Compressed result" className="max-w-full max-h-[320px] object-contain rounded" />
        </div>
        <div className="lg:col-span-6 space-y-4">
          <div>
            <label htmlFor="ex-kb" className="block text-sm font-medium mb-1">Target Maximum Size (KB)</label>
            <input id="ex-kb" type="number" min={5} max={5000} value={targetKb} onChange={(e) => setTargetKb(Math.max(5, Number(e.target.value) || 20))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[20, 30, 50, 100, 200, 500].map((v) => (
                <button key={v} type="button" onClick={() => setTargetKb(v)} className={`px-2.5 py-1 rounded border text-xs font-mono cursor-pointer ${targetKb === v ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>
                  {v} KB
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ex-fmt" className="block text-sm font-medium mb-1">Output Format</label>
            <select id="ex-fmt" value={format} onChange={(e) => setFormat(e.target.value as 'image/jpeg' | 'image/webp')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="image/jpeg">JPG (Recommended for portals)</option>
              <option value="image/webp">WebP (Higher clarity at small KB)</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={allowDownscale} onChange={(e) => setAllowDownscale(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Allow gradual dimension downscaling if quality alone cannot reach target
          </label>

          {error && <p className="text-sm text-red-700">{error}</p>}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleRun} disabled={busy} className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Compress to ≤ {targetKb} KB
            </button>
            <button type="button" onClick={() => { if (result) URL.revokeObjectURL(result.url); setResult(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar
            originalSize={loaded.file.size}
            processedSize={result.blob.size}
            originalDims={`${loaded.width}×${loaded.height}`}
            processedDims={`${result.width}×${result.height}`}
            label={result.reachedTarget ? `Met ≤ ${targetKb} KB (${result.attempts} passes)` : `Could not hit ≤ ${targetKb} KB`}
          />
          <div className={`flex items-start gap-2 text-xs p-3 rounded-lg border ${result.reachedTarget ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'}`}>
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{result.note}</span>
          </div>
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, `${sanitizeBaseName(loaded.file.name)}-under-${targetKb}kb.${format === 'image/webp' ? 'webp' : 'jpg'}`)}
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download File ({formatKB(result.blob.size)})
          </button>
        </div>
      )}
    </div>
  );
}

// 5. PHOTO & SIGNATURE VALIDATOR
export function PhotoValidatorTool() {
  const [reqMinKb, setReqMinKb] = useState(10);
  const [reqMaxKb, setReqMaxKb] = useState(50);
  const [reqW, setReqW] = useState('');
  const [reqH, setReqH] = useState('');
  const [allowedFormats, setAllowedFormats] = useState('jpg,jpeg');
  const [checks, setChecks] = useState<Array<{ label: string; actual: string; required: string; pass: boolean }>>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleValidate = async (files: File[]) => {
    setError(null);
    const file = files[0];
    setFileName(file.name);
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const kb = file.size / 1024;
    const allowed = allowedFormats.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

    const list: Array<{ label: string; actual: string; required: string; pass: boolean }> = [
      {
        label: 'File format extension',
        actual: ext ? `.${ext}` : 'none',
        required: allowed.map((a) => `.${a}`).join(', ') || 'Any',
        pass: allowed.length === 0 || allowed.includes(ext),
      },
      {
        label: 'Minimum file size',
        actual: `${kb.toFixed(1)} KB (${formatBytes(file.size)})`,
        required: `≥ ${reqMinKb} KB`,
        pass: kb >= reqMinKb,
      },
      {
        label: 'Maximum file size',
        actual: `${kb.toFixed(1)} KB (${formatBytes(file.size)})`,
        required: `≤ ${reqMaxKb} KB`,
        pass: kb <= reqMaxKb,
      },
    ];

    if (file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)) {
      try {
        const img = await loadImageFile(file);
        const wReq = Number(reqW);
        const hReq = Number(reqH);
        list.push({
          label: 'Pixel width',
          actual: `${img.width} px`,
          required: wReq > 0 ? `${wReq} px` : 'Not specified',
          pass: !(wReq > 0) || img.width === wReq,
        });
        list.push({
          label: 'Pixel height',
          actual: `${img.height} px`,
          required: hReq > 0 ? `${hReq} px` : 'Not specified',
          pass: !(hReq > 0) || img.height === hReq,
        });
        URL.revokeObjectURL(img.objectUrl);
      } catch {
        setError('Could not read image dimensions. File may be corrupted.');
      }
    }

    setChecks(list);
  };

  const allPass = checks.length > 0 && checks.every((c) => c.pass);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label htmlFor="val-minkb" className="block text-xs font-medium mb-1">Min Size (KB)</label>
          <input id="val-minkb" type="number" value={reqMinKb} onChange={(e) => setReqMinKb(Number(e.target.value) || 0)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="val-maxkb" className="block text-xs font-medium mb-1">Max Size (KB)</label>
          <input id="val-maxkb" type="number" value={reqMaxKb} onChange={(e) => setReqMaxKb(Number(e.target.value) || 0)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="val-w" className="block text-xs font-medium mb-1">Exact Width (px, opt.)</label>
          <input id="val-w" type="number" placeholder="Any" value={reqW} onChange={(e) => setReqW(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="val-h" className="block text-xs font-medium mb-1">Exact Height (px, opt.)</label>
          <input id="val-h" type="number" placeholder="Any" value={reqH} onChange={(e) => setReqH(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="val-fmt" className="block text-xs font-medium mb-1">Allowed Extensions</label>
          <input id="val-fmt" type="text" value={allowedFormats} onChange={(e) => setAllowedFormats(e.target.value)} placeholder="jpg,jpeg,pdf" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono" />
        </div>
      </div>

      <FileDropzone compact accept="image/*,.pdf" title="Select your file to validate" formatsLabel="Checks actual file size, format, and image dimensions locally" onFiles={handleValidate} />
      {error && <p className="text-sm text-red-700">{error}</p>}

      {checks.length > 0 && (
        <div className="space-y-4">
          <div className={`p-3.5 rounded-lg border flex items-center gap-2.5 text-sm font-medium ${allPass ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'}`}>
            {allPass ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <XCircle className="w-5 h-5 shrink-0" />}
            <span>
              {allPass
                ? `"${fileName}" passes all requirements you supplied.`
                : `"${fileName}" failed one or more checks below.`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                  <th className="py-2 pr-4">Check</th>
                  <th className="py-2 pr-4">Your File</th>
                  <th className="py-2 pr-4">Supplied Rule</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {checks.map((c) => (
                  <tr key={c.label}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{c.label}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs tabular-nums">{c.actual}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-slate-500">{c.required}</td>
                    <td className={`py-2.5 text-right font-semibold text-xs ${c.pass ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {c.pass ? 'PASS' : 'FAIL'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Important: FileSaathi only validates against the parameters you enter above. It does not certify compliance with any official government or university portal.
          </p>
        </div>
      )}
    </div>
  );
}

// 6. APPLICATION UPLOAD CHECKLIST GENERATOR
interface ChecklistItem {
  id: string;
  label: string;
  spec: string;
  done: boolean;
}

const DEFAULT_ITEMS: ChecklistItem[] = [
  { id: '1', label: 'Recent Passport Photograph', spec: 'Check official pixel & KB limits', done: false },
  { id: '2', label: 'Scanned Handwritten Signature', spec: 'Clear ink on white paper', done: false },
  { id: '3', label: 'Photo Identity Proof', spec: 'PDF or JPG within portal limit', done: false },
  { id: '4', label: 'Educational Qualification Certificate / Marksheet', spec: 'Self-attested if required', done: false },
  { id: '5', label: 'Category / Reservation Certificate (if applicable)', spec: 'Verify validity date', done: false },
];

export function UploadChecklistTool() {
  const [title, setTitle] = useState('My Online Application');
  const [deadline, setDeadline] = useState('');
  const [items, setItems] = useState<ChecklistItem[]>(() => {
    try {
      const saved = localStorage.getItem('filesaathi_checklist');
      return saved ? JSON.parse(saved) : DEFAULT_ITEMS;
    } catch {
      return DEFAULT_ITEMS;
    }
  });
  const [newLabel, setNewLabel] = useState('');
  const [newSpec, setNewSpec] = useState('');

  useEffect(() => {
    try { localStorage.setItem('filesaathi_checklist', JSON.stringify(items)); } catch { /* ignore */ }
  }, [items]);

  const completed = items.filter((i) => i.done).length;

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setItems((prev) => [...prev, { id: String(Date.now()), label: newLabel.trim(), spec: newSpec.trim() || 'Verify requirement', done: false }]);
    setNewLabel('');
    setNewSpec('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="chk-title" className="block text-xs font-medium mb-1">Exam / Application Name</label>
          <input id="chk-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div>
          <label htmlFor="chk-dl" className="block text-xs font-medium mb-1">Submission Deadline (optional)</label>
          <input id="chk-dl" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300 font-mono tabular-nums">
          Progress: {completed} / {items.length} ready
        </span>
        <button type="button" onClick={() => window.print()} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer no-print">
          <Printer className="w-3.5 h-3.5" /> Print Checklist
        </button>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {items.map((item) => (
          <div key={item.id} className="py-3 flex items-start justify-between gap-3">
            <label className="flex items-start gap-3 cursor-pointer flex-1">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))}
                className="mt-0.5 w-4 h-4 accent-blue-700"
              />
              <div>
                <div className={`text-sm font-medium ${item.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>{item.label}</div>
                <div className="text-xs text-slate-500">{item.spec}</div>
              </div>
            </label>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer no-print"
              aria-label={`Remove ${item.label}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={addItem} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 no-print">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Document name (e.g. Experience Certificate)"
          className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        />
        <input
          type="text"
          value={newSpec}
          onChange={(e) => setNewSpec(e.target.value)}
          placeholder="Requirement (e.g. PDF, max 200 KB)"
          className="sm:col-span-5 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        />
        <button type="submit" className="sm:col-span-2 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
          <Plus className="w-4 h-4" /> Add
        </button>
      </form>
    </div>
  );
}
