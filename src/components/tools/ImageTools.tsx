import { AlertCircle, Download, FlipHorizontal, FlipVertical, Loader2, RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  downloadBlob,
  extensionFromMime,
  formatAspectRatio,
  formatBytes,
  getMimeLabel,
  sanitizeBaseName,
} from '../../lib/format';
import {
  applyBlurOrPixelate,
  applyWatermarkToCanvas,
  canvasToBlob,
  detectFileSignature,
  loadImageFile,
  renderImage,
  replaceBackgroundColor,
  type DetectedSignature,
  type LoadedImage,
} from '../../lib/imageEngine';
import { FileComparisonBar } from '../tool/FileComparisonBar';
import { FileDropzone } from '../tool/FileDropzone';

type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

function useLoadedImage() {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (files: File[]) => {
    setError(null);
    setLoading(true);
    try {
      const next = await loadImageFile(files[0]);
      setLoaded((prev) => {
        if (prev) URL.revokeObjectURL(prev.objectUrl);
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load image.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setLoaded((prev) => {
      if (prev) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });
    setError(null);
  };

  useEffect(() => {
    return () => {
      setLoaded((prev) => {
        if (prev) URL.revokeObjectURL(prev.objectUrl);
        return null;
      });
    };
  }, []);

  return { loaded, error, loading, load, reset, setError };
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

// 1. IMAGE COMPRESSOR
export function ImageCompressorTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [quality, setQuality] = useState(72);
  const [format, setFormat] = useState<ImageMime>('image/jpeg');
  const [maxWidth, setMaxWidth] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [output, setOutput] = useState<{ blob: Blob; url: string; width: number; height: number } | null>(null);

  useEffect(() => {
    return () => {
      if (output) URL.revokeObjectURL(output.url);
    };
  }, [output]);

  const handleReset = () => {
    if (output) URL.revokeObjectURL(output.url);
    setOutput(null);
    reset();
  };

  const handleCompress = async () => {
    if (!loaded) return;
    setProcessing(true);
    setError(null);
    try {
      const mw = maxWidth.trim() ? Number(maxWidth) : 0;
      let targetW = loaded.width;
      let targetH = loaded.height;
      if (mw > 0 && loaded.width > mw) {
        targetW = Math.round(mw);
        targetH = Math.max(1, Math.round((loaded.height * mw) / loaded.width));
      }
      const res = await renderImage(loaded, {
        width: targetW,
        height: targetH,
        mime: format,
        quality: quality / 100,
      });
      const url = URL.createObjectURL(res.blob);
      setOutput((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob: res.blob, url, width: res.width, height: res.height };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Compression failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          title="Drop an image to compress"
          formatsLabel="Supports JPG, PNG, WebP · Local browser compression"
          onFiles={load}
        />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[260px] max-h-[420px] overflow-hidden">
            <img
              src={output?.url || loaded.objectUrl}
              alt="Image preview"
              className="max-w-full max-h-[380px] object-contain rounded"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Showing: {output ? 'Compressed output preview' : 'Original uploaded image'} · {loaded.file.name}
          </p>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="flex justify-between text-sm font-medium text-slate-900 dark:text-white mb-1.5">
              <label htmlFor="comp-quality">Compression Quality</label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">{quality}%</span>
            </div>
            <input
              id="comp-quality"
              type="range"
              min={10}
              max={95}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
            <div className="flex justify-between text-xs text-slate-500 mt-1">
              <span>Smaller file</span>
              <span>Higher clarity</span>
            </div>
          </div>

          <div>
            <label htmlFor="comp-fmt" className="block text-sm font-medium text-slate-900 dark:text-white mb-1.5">
              Output Format
            </label>
            <select
              id="comp-fmt"
              value={format}
              onChange={(e) => setFormat(e.target.value as ImageMime)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="image/jpeg">JPG (Best for photos & forms)</option>
              <option value="image/webp">WebP (Smallest modern format)</option>
              <option value="image/png">PNG (Lossless — ignores quality slider)</option>
            </select>
          </div>

          <div>
            <label htmlFor="comp-maxw" className="block text-sm font-medium text-slate-900 dark:text-white mb-1.5">
              Max Width (px, optional)
            </label>
            <input
              id="comp-maxw"
              type="number"
              min={100}
              max={8000}
              placeholder={`Keep original (${loaded.width} px)`}
              value={maxWidth}
              onChange={(e) => setMaxWidth(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
            />
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCompress}
              disabled={processing}
              className="flex-1 min-w-[140px] h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {processing && <Loader2 className="w-4 h-4 animate-spin" />}
              Compress Image
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {output && (
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar
            originalSize={loaded.file.size}
            processedSize={output.blob.size}
            originalDims={`${loaded.width}×${loaded.height}`}
            processedDims={`${output.width}×${output.height}`}
          />
          <button
            type="button"
            onClick={() =>
              downloadBlob(output.blob, `${sanitizeBaseName(loaded.file.name)}-compressed.${extensionFromMime(format)}`)
            }
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download Compressed Image
          </button>
        </div>
      )}
    </div>
  );
}

// 2. IMAGE RESIZER
const RESIZE_PRESETS = [
  { label: 'HD (1280×720)', w: 1280, h: 720 },
  { label: 'Full HD (1920×1080)', w: 1920, h: 1080 },
  { label: 'Square (1080×1080)', w: 1080, h: 1080 },
  { label: 'Portrait (600×800)', w: 600, h: 800 },
  { label: 'Thumbnail (400×300)', w: 400, h: 300 },
];

export function ImageResizerTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [lockRatio, setLockRatio] = useState(true);
  const [format, setFormat] = useState<ImageMime>('image/jpeg');
  const [quality, setQuality] = useState(90);
  const [output, setOutput] = useState<{ blob: Blob; url: string; width: number; height: number } | null>(null);

  useEffect(() => {
    if (loaded) {
      setWidth(loaded.width);
      setHeight(loaded.height);
    }
  }, [loaded]);

  useEffect(() => () => { if (output) URL.revokeObjectURL(output.url); }, [output]);

  const handleWidth = (val: number) => {
    const nextW = Math.max(1, val || 1);
    setWidth(nextW);
    if (lockRatio && loaded) {
      setHeight(Math.max(1, Math.round((nextW * loaded.height) / loaded.width)));
    }
  };

  const handleHeight = (val: number) => {
    const nextH = Math.max(1, val || 1);
    setHeight(nextH);
    if (lockRatio && loaded) {
      setWidth(Math.max(1, Math.round((nextH * loaded.width) / loaded.height)));
    }
  };

  const handleProcess = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const res = await renderImage(loaded, { width, height, mime: format, quality: quality / 100 });
      const url = URL.createObjectURL(res.blob);
      setOutput((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob: res.blob, url, width: res.width, height: res.height };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Resize failed.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to resize" formatsLabel="Supports JPG, PNG, WebP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-2">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[260px]">
            <img src={output?.url || loaded.objectUrl} alt="Resize preview" className="max-w-full max-h-[360px] object-contain rounded" />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Original: {loaded.width}×{loaded.height} px · Ratio {formatAspectRatio(loaded.width, loaded.height)}
          </p>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rz-w" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Width (px)</label>
              <input
                id="rz-w"
                type="number"
                min={1}
                max={10000}
                value={width}
                onChange={(e) => handleWidth(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rz-h" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Height (px)</label>
              <input
                id="rz-h"
                type="number"
                min={1}
                max={10000}
                value={height}
                onChange={(e) => handleHeight(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={lockRatio} onChange={(e) => setLockRatio(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Lock aspect ratio
          </label>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Common presets</span>
            <div className="flex flex-wrap gap-1.5">
              {RESIZE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setLockRatio(false);
                    setWidth(p.w);
                    setHeight(p.h);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rz-fmt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Format</label>
              <select
                id="rz-fmt"
                value={format}
                onChange={(e) => setFormat(e.target.value as ImageMime)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
            </div>
            <div>
              <label htmlFor="rz-q" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Quality ({quality}%)</label>
              <input
                id="rz-q"
                type="range"
                min={20}
                max={100}
                value={quality}
                disabled={format === 'image/png'}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full mt-2 accent-blue-700"
              />
            </div>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleProcess}
              className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
            >
              Resize Image
            </button>
            <button
              type="button"
              onClick={() => { if (output) URL.revokeObjectURL(output.url); setOutput(null); reset(); }}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {output && (
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar
            originalSize={loaded.file.size}
            processedSize={output.blob.size}
            originalDims={`${loaded.width}×${loaded.height}`}
            processedDims={`${output.width}×${output.height}`}
          />
          <button
            type="button"
            onClick={() =>
              downloadBlob(output.blob, `${sanitizeBaseName(loaded.file.name)}-${output.width}x${output.height}.${extensionFromMime(format)}`)
            }
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download Resized Image
          </button>
        </div>
      )}
    </div>
  );
}

// 3. IMAGE CROPPER
export function ImageCropperTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [cropPct, setCropPct] = useState({ x: 10, y: 10, w: 80, h: 80 });
  const [aspect, setAspect] = useState<'free' | '1:1' | '4:3' | '16:9' | '3.5:4.5'>('free');
  const [format, setFormat] = useState<ImageMime>('image/jpeg');
  const [output, setOutput] = useState<{ blob: Blob; url: string; width: number; height: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; orig: typeof cropPct } | null>(null);

  useEffect(() => () => { if (output) URL.revokeObjectURL(output.url); }, [output]);

  const applyAspect = (mode: typeof aspect) => {
    setAspect(mode);
    if (!loaded || mode === 'free') return;
    const ratios: Record<string, number> = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3.5:4.5': 3.5 / 4.5 };
    const r = ratios[mode];
    const imgRatio = loaded.width / loaded.height;
    let w = 80;
    let h = (w * imgRatio) / r;
    if (h > 85) {
      h = 85;
      w = (h * r) / imgRatio;
    }
    setCropPct({ x: (100 - w) / 2, y: (100 - h) / 2, w, h });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, orig: { ...cropPct } };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * 100;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * 100;
    const nx = Math.max(0, Math.min(100 - dragRef.current.orig.w, dragRef.current.orig.x + dx));
    const ny = Math.max(0, Math.min(100 - dragRef.current.orig.h, dragRef.current.orig.y + dy));
    setCropPct({ ...dragRef.current.orig, x: nx, y: ny });
  };

  const handleCrop = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const crop = {
        x: (cropPct.x / 100) * loaded.width,
        y: (cropPct.y / 100) * loaded.height,
        w: (cropPct.w / 100) * loaded.width,
        h: (cropPct.h / 100) * loaded.height,
      };
      const res = await renderImage(loaded, { crop, mime: format, quality: 0.92 });
      const url = URL.createObjectURL(res.blob);
      setOutput((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob: res.blob, url, width: res.width, height: res.height };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Crop failed.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to crop" formatsLabel="Supports JPG, PNG, WebP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-900 p-4 flex items-center justify-center">
            <div ref={frameRef} className="relative inline-block select-none touch-none max-w-full">
              <img src={loaded.objectUrl} alt="Crop canvas" className="block max-w-full max-h-[420px] opacity-55" draggable={false} />
              <div
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={() => { dragRef.current = null; }}
                style={{
                  left: `${cropPct.x}%`,
                  top: `${cropPct.y}%`,
                  width: `${cropPct.w}%`,
                  height: `${cropPct.h}%`,
                }}
                className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-move overflow-hidden"
              >
                <div className="w-full h-full grid grid-cols-3 grid-rows-3 pointer-events-none">
                  <div className="border-r border-b border-white/40" />
                  <div className="border-r border-b border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-r border-b border-white/40" />
                  <div className="border-r border-b border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-r border-white/40" />
                  <div className="border-r border-white/40" />
                  <div />
                </div>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Drag inside the bright box to reposition. Crop output:{' '}
            <span className="font-mono tabular-nums">
              {Math.round((cropPct.w / 100) * loaded.width)}×{Math.round((cropPct.h / 100) * loaded.height)} px
            </span>
          </p>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Aspect ratio</span>
            <div className="flex flex-wrap gap-1.5">
              {(['free', '1:1', '4:3', '16:9', '3.5:4.5'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => applyAspect(mode)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                    aspect === mode
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {mode === 'free' ? 'Free' : mode}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                <span>Crop Width</span>
                <span className="font-mono tabular-nums">{Math.round(cropPct.w)}%</span>
              </label>
              <input
                type="range"
                min={10}
                max={100}
                value={cropPct.w}
                onChange={(e) => {
                  const nw = Number(e.target.value);
                  setCropPct((c) => ({ ...c, w: nw, x: Math.min(c.x, 100 - nw) }));
                }}
                className="w-full accent-blue-700"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                <span>Crop Height</span>
                <span className="font-mono tabular-nums">{Math.round(cropPct.h)}%</span>
              </label>
              <input
                type="range"
                min={10}
                max={100}
                value={cropPct.h}
                onChange={(e) => {
                  const nh = Number(e.target.value);
                  setCropPct((c) => ({ ...c, h: nh, y: Math.min(c.y, 100 - nh) }));
                }}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="crop-fmt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Output Format</label>
            <select
              id="crop-fmt"
              value={format}
              onChange={(e) => setFormat(e.target.value as ImageMime)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="image/jpeg">JPG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
            </select>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleCrop} className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">
              Crop Image
            </button>
            <button type="button" onClick={() => { if (output) URL.revokeObjectURL(output.url); setOutput(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
              Reset
            </button>
          </div>
        </div>
      </div>

      {output && (
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <img src={output.url} alt="Cropped preview" className="h-28 w-auto rounded border border-slate-200 dark:border-slate-700" />
            <div className="space-y-2 flex-1 w-full">
              <FileComparisonBar
                originalSize={loaded.file.size}
                processedSize={output.blob.size}
                originalDims={`${loaded.width}×${loaded.height}`}
                processedDims={`${output.width}×${output.height}`}
              />
              <button
                type="button"
                onClick={() => downloadBlob(output.blob, `${sanitizeBaseName(loaded.file.name)}-cropped.${extensionFromMime(format)}`)}
                className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Cropped Image
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 4. IMAGE CONVERTER (also serves JPG->PNG, PNG->JPG, WebP->JPG)
export function ImageConverterTool({ defaultTarget = 'image/png' }: { defaultTarget?: ImageMime }) {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [target, setTarget] = useState<ImageMime>(defaultTarget);
  const [quality, setQuality] = useState(90);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [output, setOutput] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => setTarget(defaultTarget), [defaultTarget]);
  useEffect(() => () => { if (output) URL.revokeObjectURL(output.url); }, [output]);

  const handleConvert = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const res = await renderImage(loaded, {
        mime: target,
        quality: quality / 100,
        backgroundColor: target === 'image/jpeg' ? bgColor : 'transparent',
      });
      const url = URL.createObjectURL(res.blob);
      setOutput((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob: res.blob, url };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to convert" formatsLabel="Supports JPG, PNG, WebP, GIF, BMP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-6 rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-3 flex items-center justify-center min-h-[240px]">
          <img src={output?.url || loaded.objectUrl} alt="Convert preview" className="max-w-full max-h-[340px] object-contain rounded" />
        </div>
        <div className="md:col-span-6 space-y-4">
          <div className="text-sm text-slate-600 dark:text-slate-400">
            Source format: <strong className="text-slate-900 dark:text-white">{getMimeLabel(loaded.mime)}</strong> ·{' '}
            <span className="font-mono tabular-nums">{formatBytes(loaded.file.size)}</span>
          </div>

          <div>
            <label htmlFor="conv-target" className="block text-sm font-medium text-slate-900 dark:text-white mb-1.5">Convert to</label>
            <select
              id="conv-target"
              value={target}
              onChange={(e) => setTarget(e.target.value as ImageMime)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="image/jpeg">JPG (.jpg)</option>
              <option value="image/png">PNG (.png)</option>
              <option value="image/webp">WebP (.webp)</option>
            </select>
          </div>

          {target !== 'image/png' && (
            <div>
              <label className="flex justify-between text-sm font-medium text-slate-900 dark:text-white mb-1">
                <span>Quality</span>
                <span className="font-mono tabular-nums">{quality}%</span>
              </label>
              <input type="range" min={15} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full accent-blue-700" />
            </div>
          )}

          {target === 'image/jpeg' && (
            <div className="flex items-center gap-3">
              <label htmlFor="conv-bg" className="text-sm font-medium text-slate-900 dark:text-white">Transparency fill color:</label>
              <input id="conv-bg" type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-9 h-9 rounded border border-slate-300 cursor-pointer" />
              <span className="text-xs font-mono text-slate-500">{bgColor}</span>
            </div>
          )}

          {error && <ErrorAlert message={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleConvert} className="flex-1 h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">
              Convert Image
            </button>
            <button type="button" onClick={() => { if (output) URL.revokeObjectURL(output.url); setOutput(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
              Reset
            </button>
          </div>
        </div>
      </div>

      {output && (
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <FileComparisonBar originalSize={loaded.file.size} processedSize={output.blob.size} label={`Converted to ${extensionFromMime(target).toUpperCase()}`} />
          <button
            type="button"
            onClick={() => downloadBlob(output.blob, `${sanitizeBaseName(loaded.file.name)}.${extensionFromMime(target)}`)}
            className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download {extensionFromMime(target).toUpperCase()}
          </button>
        </div>
      )}
    </div>
  );
}

// 5. IMAGE ROTATOR & FLIPPER
export function ImageRotatorTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [angle, setAngle] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [format, setFormat] = useState<ImageMime>('image/jpeg');

  const handleDownload = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const res = await renderImage(loaded, {
        mime: format,
        quality: 0.92,
        rotationDeg: angle,
        flipX,
        flipY,
      });
      downloadBlob(res.blob, `${sanitizeBaseName(loaded.file.name)}-rotated.${extensionFromMime(format)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save rotated image.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to rotate or flip" formatsLabel="Supports JPG, PNG, WebP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 flex items-center justify-center min-h-[300px] overflow-hidden">
        <img
          src={loaded.objectUrl}
          alt="Rotated preview"
          style={{ transform: `rotate(${angle}deg) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` }}
          className="max-w-full max-h-[340px] object-contain transition-transform duration-150"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={() => setAngle((a) => (a - 90) % 360)} className="h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
          <RotateCcw className="w-4 h-4" /> -90°
        </button>
        <button type="button" onClick={() => setAngle((a) => (a + 90) % 360)} className="h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
          <RotateCw className="w-4 h-4" /> +90°
        </button>
        <button type="button" onClick={() => setFlipX((v) => !v)} className={`h-10 px-3.5 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer ${flipX ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-300 dark:border-slate-700'}`}>
          <FlipHorizontal className="w-4 h-4" /> Flip Horizontal
        </button>
        <button type="button" onClick={() => setFlipY((v) => !v)} className={`h-10 px-3.5 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer ${flipY ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'border-slate-300 dark:border-slate-700'}`}>
          <FlipVertical className="w-4 h-4" /> Flip Vertical
        </button>
        <select value={format} onChange={(e) => setFormat(e.target.value as ImageMime)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value="image/jpeg">JPG</option>
          <option value="image/png">PNG</option>
          <option value="image/webp">WebP</option>
        </select>
      </div>

      <div>
        <label className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
          <span>Custom Angle</span>
          <span className="font-mono tabular-nums">{angle}°</span>
        </label>
        <input type="range" min={-180} max={180} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-blue-700" />
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleDownload} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Image
        </button>
        <button type="button" onClick={() => { setAngle(0); setFlipX(false); setFlipY(false); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
          Reset
        </button>
      </div>
    </div>
  );
}

// 6. WHITE BACKGROUND MAKER
export function WhiteBackgroundTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [targetHex, setTargetHex] = useState('#D8DCE2');
  const [replacement, setReplacement] = useState<'#FFFFFF' | '#DBEAFE' | '#FEE2E2' | 'transparent'>('#FFFFFF');
  const [tolerance, setTolerance] = useState(24);
  const [softness, setSoftness] = useState(14);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [canvasRef, setCanvasRef] = useState<HTMLCanvasElement | null>(null);

  const runPreview = (img: LoadedImage, hex: string, rep: typeof replacement, tol: number, soft: number) => {
    const clean = hex.replace('#', '');
    const rgb: [number, number, number] = [
      parseInt(clean.slice(0, 2), 16) || 220,
      parseInt(clean.slice(2, 4), 16) || 220,
      parseInt(clean.slice(4, 6), 16) || 220,
    ];
    const c = replaceBackgroundColor(img, rgb, rep, tol, soft);
    setCanvasRef(c);
    setPreviewUrl(c.toDataURL('image/png'));
  };

  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(() => runPreview(loaded, targetHex, replacement, tolerance, softness), 60);
    return () => window.clearTimeout(t);
  }, [loaded, targetHex, replacement, tolerance, softness]);

  const handleSampleClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!loaded) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(loaded.width - 1, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * loaded.width)));
    const y = Math.min(loaded.height - 1, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * loaded.height)));
    const tmp = document.createElement('canvas');
    tmp.width = loaded.width;
    tmp.height = loaded.height;
    const ctx = tmp.getContext('2d')!;
    ctx.drawImage(loaded.img, 0, 0);
    const px = ctx.getImageData(x, y, 1, 1).data;
    const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    setTargetHex(hex);
  };

  const handleDownload = async () => {
    if (!canvasRef || !loaded) return;
    setError(null);
    try {
      const mime = replacement === 'transparent' ? 'image/png' : 'image/jpeg';
      const blob = await canvasToBlob(canvasRef, mime, 0.92);
      downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-clean-bg.${extensionFromMime(mime)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop a photo or signature scan" formatsLabel="Best results with plain or evenly lit backgrounds" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Original (click background to sample color)</span>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 flex items-center justify-center min-h-[240px]">
            <img src={loaded.objectUrl} onClick={handleSampleClick} alt="Click to pick background color" className="max-w-full max-h-[300px] object-contain cursor-crosshair rounded" />
          </div>
        </div>
        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Processed Preview</span>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-2 flex items-center justify-center min-h-[240px]">
            {previewUrl && <img src={previewUrl} alt="Clean background preview" className="max-w-full max-h-[300px] object-contain rounded" />}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Background color to replace</label>
          <div className="flex items-center gap-2">
            <input type="color" value={targetHex} onChange={(e) => setTargetHex(e.target.value)} className="w-10 h-9 rounded border border-slate-300 cursor-pointer" />
            <span className="text-xs font-mono">{targetHex}</span>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">New background</label>
          <select value={replacement} onChange={(e) => setReplacement(e.target.value as typeof replacement)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
            <option value="#FFFFFF">Pure White (#FFFFFF)</option>
            <option value="#DBEAFE">Light Blue</option>
            <option value="#FEE2E2">Soft Off-White / Tint</option>
            <option value="transparent">Transparent (PNG)</option>
          </select>
        </div>
        <div>
          <label className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            <span>Tolerance</span><span className="font-mono tabular-nums">{tolerance}</span>
          </label>
          <input type="range" min={5} max={85} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-full accent-blue-700 mt-1.5" />
        </div>
        <div>
          <label className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            <span>Edge Softness</span><span className="font-mono tabular-nums">{softness}</span>
          </label>
          <input type="range" min={1} max={40} value={softness} onChange={(e) => setSoftness(Number(e.target.value))} className="w-full accent-blue-700 mt-1.5" />
        </div>
      </div>

      {error && <ErrorAlert message={error} />}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Tip: Color-based replacement works best on portraits, ID photos, or signatures against a relatively uniform wall or paper sheet.
      </p>

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleDownload} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Download Result
        </button>
        <button type="button" onClick={() => { setPreviewUrl(null); setCanvasRef(null); reset(); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">
          Reset
        </button>
      </div>
    </div>
  );
}

// 7. IMAGE WATERMARK
export function ImageWatermarkTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [text, setText] = useState('SAMPLE COPY');
  const [color, setColor] = useState('#0F172A');
  const [opacity, setOpacity] = useState(0.32);
  const [fontSize, setFontSize] = useState(42);
  const [angleDeg, setAngleDeg] = useState(-30);
  const [position, setPosition] = useState<'center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'tile'>('tile');

  const previewUrl = useMemo(() => {
    if (!loaded) return '';
    return applyWatermarkToCanvas(loaded, { text, color, opacity, fontSize, angleDeg, position }).toDataURL('image/jpeg', 0.85);
  }, [loaded, text, color, opacity, fontSize, angleDeg, position]);

  const handleDownload = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const c = applyWatermarkToCanvas(loaded, { text, color, opacity, fontSize, angleDeg, position });
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-watermarked.jpg`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save watermarked image.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to watermark" formatsLabel="Supports JPG, PNG, WebP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[280px]">
          <img src={previewUrl} alt="Watermarked preview" className="max-w-full max-h-[380px] object-contain rounded" />
        </div>
        <div className="lg:col-span-5 space-y-4">
          <div>
            <label htmlFor="wm-txt" className="block text-xs font-medium mb-1">Watermark Text</label>
            <input id="wm-txt" type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="wm-pos" className="block text-xs font-medium mb-1">Placement</label>
              <select id="wm-pos" value={position} onChange={(e) => setPosition(e.target.value as typeof position)} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="tile">Repeated Tile</option>
                <option value="center">Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div>
              <label htmlFor="wm-col" className="block text-xs font-medium mb-1">Color</label>
              <input id="wm-col" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-10 rounded border border-slate-300 cursor-pointer" />
            </div>
          </div>
          <div>
            <label className="flex justify-between text-xs mb-1"><span>Opacity</span><span className="font-mono">{Math.round(opacity * 100)}%</span></label>
            <input type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-blue-700" />
          </div>
          <div>
            <label className="flex justify-between text-xs mb-1"><span>Font Size</span><span className="font-mono">{fontSize} px</span></label>
            <input type="range" min={14} max={140} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full accent-blue-700" />
          </div>
          <div>
            <label className="flex justify-between text-xs mb-1"><span>Rotation Angle</span><span className="font-mono">{angleDeg}°</span></label>
            <input type="range" min={-90} max={90} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full accent-blue-700" />
          </div>
          {error && <ErrorAlert message={error} />}
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleDownload} className="flex-1 h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              <Download className="w-4 h-4" /> Download
            </button>
            <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 8. IMAGE BLUR & PIXELATE
export function ImageBlurTool() {
  const { loaded, error, load, reset, setError } = useLoadedImage();
  const [mode, setMode] = useState<'blur' | 'pixelate'>('pixelate');
  const [strength, setStrength] = useState(12);
  const [regionOnly, setRegionOnly] = useState(true);
  const [region, setRegion] = useState({ x: 0.25, y: 0.25, w: 0.5, h: 0.3 });

  const previewUrl = useMemo(() => {
    if (!loaded) return '';
    return applyBlurOrPixelate(loaded, { mode, strength, regionOnly, region }).toDataURL('image/jpeg', 0.85);
  }, [loaded, mode, strength, regionOnly, region]);

  const handleDownload = async () => {
    if (!loaded) return;
    setError(null);
    try {
      const c = applyBlurOrPixelate(loaded, { mode, strength, regionOnly, region });
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-${mode}.jpg`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save image.');
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to blur or redact" formatsLabel="Supports JPG, PNG, WebP · Private local redaction" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[280px]">
          <img src={previewUrl} alt="Blur preview" className="max-w-full max-h-[380px] object-contain rounded" />
        </div>
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setMode('pixelate')} className={`h-9 rounded-lg text-sm font-medium border cursor-pointer ${mode === 'pixelate' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Pixelate</button>
            <button type="button" onClick={() => setMode('blur')} className={`h-9 rounded-lg text-sm font-medium border cursor-pointer ${mode === 'blur' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>Smooth Blur</button>
          </div>

          <div>
            <label className="flex justify-between text-xs mb-1"><span>Intensity</span><span className="font-mono">{strength}</span></label>
            <input type="range" min={3} max={36} value={strength} onChange={(e) => setStrength(Number(e.target.value))} className="w-full accent-blue-700" />
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={regionOnly} onChange={(e) => setRegionOnly(e.target.checked)} className="w-4 h-4 accent-blue-700" />
            Apply to rectangular region only
          </label>

          {regionOnly && (
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="flex justify-between mb-0.5"><span>Left Position</span><span className="font-mono">{Math.round(region.x * 100)}%</span></label>
                <input type="range" min={0} max={90} value={Math.round(region.x * 100)} onChange={(e) => setRegion((r) => ({ ...r, x: Number(e.target.value) / 100 }))} className="w-full accent-blue-700" />
              </div>
              <div>
                <label className="flex justify-between mb-0.5"><span>Top Position</span><span className="font-mono">{Math.round(region.y * 100)}%</span></label>
                <input type="range" min={0} max={90} value={Math.round(region.y * 100)} onChange={(e) => setRegion((r) => ({ ...r, y: Number(e.target.value) / 100 }))} className="w-full accent-blue-700" />
              </div>
              <div>
                <label className="flex justify-between mb-0.5"><span>Width</span><span className="font-mono">{Math.round(region.w * 100)}%</span></label>
                <input type="range" min={5} max={100} value={Math.round(region.w * 100)} onChange={(e) => setRegion((r) => ({ ...r, w: Number(e.target.value) / 100 }))} className="w-full accent-blue-700" />
              </div>
              <div>
                <label className="flex justify-between mb-0.5"><span>Height</span><span className="font-mono">{Math.round(region.h * 100)}%</span></label>
                <input type="range" min={5} max={100} value={Math.round(region.h * 100)} onChange={(e) => setRegion((r) => ({ ...r, h: Number(e.target.value) / 100 }))} className="w-full accent-blue-700" />
              </div>
            </div>
          )}

          {error && <ErrorAlert message={error} />}

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleDownload} className="flex-1 h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
              <Download className="w-4 h-4" /> Download
            </button>
            <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer">Reset</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 9. IMAGE METADATA & INFO VIEWER
export function ImageMetadataTool() {
  const { loaded, error, load, reset } = useLoadedImage();
  const [sig, setSig] = useState<DetectedSignature | null>(null);

  useEffect(() => {
    if (!loaded) {
      setSig(null);
      return;
    }
    detectFileSignature(loaded.file).then(setSig).catch(() => setSig(null));
  }, [loaded]);

  if (!loaded) {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" title="Drop an image to inspect details" formatsLabel="Supports JPG, PNG, WebP, GIF, BMP" onFiles={load} />
        {error && <ErrorAlert message={error} />}
      </div>
    );
  }

  const mp = ((loaded.width * loaded.height) / 1_000_000).toFixed(2);
  const rows = [
    ['File Name', loaded.file.name],
    ['File Size', `${formatBytes(loaded.file.size)} (${loaded.file.size.toLocaleString()} bytes)`],
    ['Dimensions', `${loaded.width} × ${loaded.height} pixels`],
    ['Megapixels', `${mp} MP`],
    ['Aspect Ratio', formatAspectRatio(loaded.width, loaded.height)],
    ['Browser MIME Type', getMimeLabel(loaded.mime)],
    ['True Signature (Header)', sig ? sig.detectedFormat : 'Inspecting…'],
    ['Extension Match', sig ? (sig.matchesExtension ? 'Matches file signature' : 'Mismatch — renamed extension detected') : '—'],
    ['Print Size at 300 DPI', `${((loaded.width / 300) * 2.54).toFixed(2)} × ${((loaded.height / 300) * 2.54).toFixed(2)} cm`],
    ['Print Size at 150 DPI', `${((loaded.width / 150) * 2.54).toFixed(2)} × ${((loaded.height / 150) * 2.54).toFixed(2)} cm`],
    ['Last Modified', new Date(loaded.file.lastModified).toLocaleString()],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-3 flex items-center justify-center min-h-[220px]">
            <img src={loaded.objectUrl} alt="Inspected image" className="max-w-full max-h-[280px] object-contain rounded" />
          </div>
          <button type="button" onClick={reset} className="w-full h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
            Inspect Another Image
          </button>
        </div>

        <div className="lg:col-span-8 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map(([k, v]) => (
                <tr key={k}>
                  <th className="py-2.5 pr-4 text-left font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap w-48">{k}</th>
                  <td className="py-2.5 text-slate-900 dark:text-white font-mono text-xs sm:text-sm tabular-nums break-all">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
