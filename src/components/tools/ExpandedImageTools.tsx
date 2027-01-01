import { AlertCircle, Copy, Download, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import { canvasToBlob, loadImageFile, type LoadedImage } from '../../lib/imageEngine';
import { FileDropzone } from '../tool/FileDropzone';

function useLoaded() {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = async (files: File[]) => {
    setError(null);
    try {
      const next = await loadImageFile(files[0]);
      setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return next; });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load image.');
    }
  };
  const reset = () => {
    setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return null; });
    setError(null);
  };
  useEffect(() => () => { setLoaded((prev) => { if (prev) URL.revokeObjectURL(prev.objectUrl); return null; }); }, []);
  return { loaded, error, load, reset, setError };
}

// 1. IMAGE ADJUSTMENTS, GRAYSCALE, B&W, INVERT & SHARPEN
export function ImageAdjustmentsTool({ preset = 'custom' }: { preset?: 'custom' | 'grayscale' | 'bw' | 'invert' }) {
  const { loaded, error, load, reset } = useLoaded();
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(preset === 'bw' ? 180 : 100);
  const [saturation, setSaturation] = useState(preset === 'grayscale' || preset === 'bw' ? 0 : 100);
  const [invert, setInvert] = useState(preset === 'invert');
  const [bwThreshold, setBwThreshold] = useState(preset === 'bw' ? 140 : 0);
  const [sharpen, setSharpen] = useState(false);

  const previewUrl = useMemo(() => {
    if (!loaded) return '';
    const c = document.createElement('canvas');
    c.width = loaded.width;
    c.height = loaded.height;
    const ctx = c.getContext('2d')!;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) invert(${invert ? 100 : 0}%)`;
    ctx.drawImage(loaded.img, 0, 0);
    ctx.filter = 'none';

    if (bwThreshold > 0) {
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = lum < bwThreshold ? 0 : 255;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (sharpen) {
      const src = ctx.getImageData(0, 0, c.width, c.height);
      const dst = ctx.createImageData(c.width, c.height);
      const w = c.width;
      const h = c.height;
      const k = [0, -1, 0, -1, 5, -1, 0, -1, 0];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          for (let ch = 0; ch < 3; ch++) {
            let sum = 0;
            for (let ky = -1; ky <= 1; ky++) {
              for (let kx = -1; kx <= 1; kx++) {
                sum += src.data[((y + ky) * w + (x + kx)) * 4 + ch] * k[(ky + 1) * 3 + (kx + 1)];
              }
            }
            dst.data[(y * w + x) * 4 + ch] = Math.min(255, Math.max(0, sum));
          }
          dst.data[(y * w + x) * 4 + 3] = 255;
        }
      }
      ctx.putImageData(dst, 0, 0);
    }
    return c.toDataURL('image/jpeg', 0.9);
  }, [loaded, brightness, contrast, saturation, invert, bwThreshold, sharpen]);

  const download = async () => {
    if (!loaded || !previewUrl) return;
    const blob = await (await fetch(previewUrl)).blob();
    downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-adjusted.jpg`);
  };

  if (!loaded) return <FileDropzone accept="image/*" title="Drop an image to adjust colors & filters" onFiles={load} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[260px]">
        <img src={previewUrl} alt="Adjusted preview" className="max-w-full max-h-[380px] object-contain rounded" />
      </div>
      <div className="lg:col-span-5 space-y-3.5 text-xs">
        <div><label className="flex justify-between mb-1"><span>Brightness</span><span className="font-mono">{brightness}%</span></label><input type="range" min={20} max={200} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div><label className="flex justify-between mb-1"><span>Contrast</span><span className="font-mono">{contrast}%</span></label><input type="range" min={20} max={250} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div><label className="flex justify-between mb-1"><span>Saturation</span><span className="font-mono">{saturation}%</span></label><input type="range" min={0} max={250} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div><label className="flex justify-between mb-1"><span>Black & White Cutoff (0 = off)</span><span className="font-mono">{bwThreshold}</span></label><input type="range" min={0} max={240} value={bwThreshold} onChange={(e) => setBwThreshold(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Invert colors</label>
        <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={sharpen} onChange={(e) => setSharpen(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Apply crisp sharpen filter</label>
        {error && <p className="text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" onClick={download} className="flex-1 h-10 px-4 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download JPG</button>
          <button type="button" onClick={() => { setBrightness(100); setContrast(100); setSaturation(100); setInvert(false); setBwThreshold(0); setSharpen(false); }} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Zero</button>
          <button type="button" onClick={reset} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Reset</button>
        </div>
      </div>
    </div>
  );
}

// 2. IMAGE BORDER, PADDING, ROUNDED CORNERS & SHADOW
export function ImageFrameEditorTool() {
  const { loaded, load, reset } = useLoaded();
  const [padding, setPadding] = useState(32);
  const [radius, setRadius] = useState(18);
  const [borderWidth, setBorderWidth] = useState(2);
  const [borderColor, setBorderColor] = useState('#CBD5E1');
  const [bgColor, setBgColor] = useState('#F1F5F9');
  const [shadow, setShadow] = useState(true);

  const previewUrl = useMemo(() => {
    if (!loaded) return '';
    const c = document.createElement('canvas');
    c.width = loaded.width + padding * 2;
    c.height = loaded.height + padding * 2;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, c.width, c.height);

    const drawRound = (x: number, y: number, w: number, h: number, r: number) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };

    if (shadow && padding >= 12) {
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
      ctx.shadowBlur = Math.min(40, padding * 0.9);
      ctx.shadowOffsetY = Math.min(16, padding * 0.35);
      drawRound(padding, padding, loaded.width, loaded.height, radius);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    drawRound(padding, padding, loaded.width, loaded.height, radius);
    ctx.clip();
    ctx.drawImage(loaded.img, padding, padding);
    ctx.restore();

    if (borderWidth > 0) {
      drawRound(padding, padding, loaded.width, loaded.height, radius);
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = borderWidth;
      ctx.stroke();
    }
    return c.toDataURL('image/png');
  }, [loaded, padding, radius, borderWidth, borderColor, bgColor, shadow]);

  if (!loaded) return <FileDropzone accept="image/*" title="Drop an image to add padding, border, shadow, or rounded corners" onFiles={load} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-4 flex items-center justify-center">
        <img src={previewUrl} alt="Framed preview" className="max-w-full max-h-[380px] object-contain" />
      </div>
      <div className="lg:col-span-5 space-y-3.5 text-xs">
        <div><label className="flex justify-between mb-1"><span>Padding</span><span className="font-mono">{padding} px</span></label><input type="range" min={0} max={120} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div><label className="flex justify-between mb-1"><span>Corner Radius</span><span className="font-mono">{radius} px</span></label><input type="range" min={0} max={120} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div><label className="flex justify-between mb-1"><span>Border Thickness</span><span className="font-mono">{borderWidth} px</span></label><input type="range" min={0} max={24} value={borderWidth} onChange={(e) => setBorderWidth(Number(e.target.value))} className="w-full accent-blue-700" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block mb-1">Backdrop Color</label><input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-full h-9 rounded border border-slate-300 cursor-pointer" /></div>
          <div><label className="block mb-1">Border Color</label><input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="w-full h-9 rounded border border-slate-300 cursor-pointer" /></div>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Soft drop shadow</label>
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" onClick={async () => downloadBlob(await (await fetch(previewUrl)).blob(), `${sanitizeBaseName(loaded.file.name)}-framed.png`)} className="flex-1 h-10 px-4 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download PNG</button>
          <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Reset</button>
        </div>
      </div>
    </div>
  );
}

// 3. IMAGE COLLAGE MAKER
export function ImageCollageMakerTool() {
  const [items, setItems] = useState<Array<{ id: string; loaded: LoadedImage }>>([]);
  const [cols, setCols] = useState(2);
  const [gap, setGap] = useState(12);
  const [bg, setBg] = useState('#FFFFFF');
  const [outSize, setOutSize] = useState(1200);

  const add = async (files: File[]) => {
    const added = await Promise.all(files.slice(0, 9 - items.length).map(async (f, i) => ({ id: `${Date.now()}-${i}`, loaded: await loadImageFile(f) })));
    setItems((prev) => [...prev, ...added]);
  };

  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => { itemsRef.current.forEach((it) => URL.revokeObjectURL(it.loaded.objectUrl)); }, []);

  const renderCollage = () => {
    const rows = Math.max(1, Math.ceil(items.length / cols));
    const cellW = Math.floor((outSize - gap * (cols + 1)) / cols);
    const cellH = cellW;
    const c = document.createElement('canvas');
    c.width = outSize;
    c.height = rows * cellH + gap * (rows + 1);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);

    items.forEach((it, idx) => {
      const r = Math.floor(idx / cols);
      const col = idx % cols;
      const x = gap + col * (cellW + gap);
      const y = gap + r * (cellH + gap);
      const srcRatio = it.loaded.width / it.loaded.height;
      let sx = 0; let sy = 0; let sw = it.loaded.width; let sh = it.loaded.height;
      if (srcRatio > 1) { sw = it.loaded.height; sx = (it.loaded.width - sw) / 2; }
      else { sh = it.loaded.width; sy = (it.loaded.height - sh) / 2; }
      ctx.drawImage(it.loaded.img, sx, sy, sw, sh, x, y, cellW, cellH);
    });
    return c;
  };

  return (
    <div className="space-y-5">
      <FileDropzone compact accept="image/*" multiple title="Add 2–9 images to build a grid collage" onFiles={add} />
      {items.length > 0 && (
        <>
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-xs mb-1">Columns</label><select value={cols} onChange={(e) => setCols(Number(e.target.value))} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} columns</option>)}</select></div>
            <div><label className="block text-xs mb-1">Spacing (px)</label><input type="number" min={0} max={48} value={gap} onChange={(e) => setGap(Number(e.target.value) || 0)} className="w-24 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
            <div><label className="block text-xs mb-1">Width (px)</label><select value={outSize} onChange={(e) => setOutSize(Number(e.target.value))} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"><option value={1080}>1080 px</option><option value={1600}>1600 px</option><option value={2400}>2400 px</option></select></div>
            <div><label className="block text-xs mb-1">Background</label><input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-12 h-9 rounded border border-slate-300 cursor-pointer" /></div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {items.map((it) => (
              <div key={it.id} className="relative rounded border border-slate-200 dark:border-slate-800 overflow-hidden aspect-square">
                <img src={it.loaded.objectUrl} alt="" className="w-full h-full object-cover" />
                <button type="button" onClick={() => { URL.revokeObjectURL(it.loaded.objectUrl); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="absolute top-1 right-1 p-1 rounded bg-slate-900/70 text-white cursor-pointer" aria-label="Remove"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={async () => { const blob = await canvasToBlob(renderCollage(), 'image/jpeg', 0.92); downloadBlob(blob, 'filesaathi-collage.jpg'); }} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download Collage JPG</button>
            <button type="button" onClick={() => { items.forEach((i) => URL.revokeObjectURL(i.loaded.objectUrl)); setItems([]); }} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Clear</button>
          </div>
        </>
      )}
    </div>
  );
}

// 4. IMAGE COLOR PICKER & PIXEL INSPECTOR
export function ImageColorPickerTool() {
  const { loaded, load, reset } = useLoaded();
  const [swatches, setSwatches] = useState<Array<{ hex: string; rgb: string; x: number; y: number }>>([]);
  const [copied, setCopied] = useState('');

  const handlePick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!loaded) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(loaded.width - 1, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * loaded.width)));
    const y = Math.min(loaded.height - 1, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * loaded.height)));
    const c = document.createElement('canvas');
    c.width = loaded.width;
    c.height = loaded.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(loaded.img, 0, 0);
    const px = ctx.getImageData(x, y, 1, 1).data;
    const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    setSwatches((prev) => [{ hex, rgb: `rgb(${px[0]}, ${px[1]}, ${px[2]})`, x, y }, ...prev.filter((s) => s.hex !== hex)].slice(0, 10));
  };

  if (!loaded) return <FileDropzone accept="image/*" title="Drop an image to inspect exact pixel colors" onFiles={load} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-2">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center">
          <img src={loaded.objectUrl} onClick={handlePick} alt="Click to pick color" className="max-w-full max-h-[380px] object-contain cursor-crosshair rounded" />
        </div>
        <p className="text-xs text-slate-500">Click anywhere on the image to sample HEX & RGB values.</p>
      </div>
      <div className="lg:col-span-5 space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-sm font-semibold">Sampled Colors</span>
          <button type="button" onClick={reset} className="text-xs text-slate-500 hover:underline cursor-pointer">New Image</button>
        </div>
        {swatches.length === 0 ? (
          <p className="text-xs text-slate-500">No colors picked yet.</p>
        ) : (
          <div className="space-y-2">
            {swatches.map((s) => (
              <button
                key={s.hex}
                type="button"
                onClick={() => { navigator.clipboard.writeText(s.hex); setCopied(s.hex); setTimeout(() => setCopied(''), 1200); }}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left hover:border-blue-500 cursor-pointer"
              >
                <span className="w-9 h-9 rounded border border-slate-300 shrink-0" style={{ backgroundColor: s.hex }} />
                <div className="flex-1 min-w-0 font-mono text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">{s.hex} {copied === s.hex && '(Copied)'}</div>
                  <div className="text-slate-500">{s.rgb} · ({s.x}, {s.y})</div>
                </div>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 5. IMAGE COMPARISON SLIDER
export function ImageCompareTool() {
  const [left, setLeft] = useState<LoadedImage | null>(null);
  const [right, setRight] = useState<LoadedImage | null>(null);
  const [split, setSplit] = useState(50);

  const leftRef = useRef(left);
  const rightRef = useRef(right);
  leftRef.current = left;
  rightRef.current = right;
  useEffect(() => () => {
    if (leftRef.current) URL.revokeObjectURL(leftRef.current.objectUrl);
    if (rightRef.current) URL.revokeObjectURL(rightRef.current.objectUrl);
  }, []);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FileDropzone compact accept="image/*" title={left ? `Before: ${left.file.name}` : 'Upload First Image (Before)'} onFiles={async (fs) => setLeft(await loadImageFile(fs[0]))} />
        <FileDropzone compact accept="image/*" title={right ? `After: ${right.file.name}` : 'Upload Second Image (After)'} onFiles={async (fs) => setRight(await loadImageFile(fs[0]))} />
      </div>
      {left && right && (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 max-h-[460px] flex items-center justify-center">
            <img src={right.objectUrl} alt="After" className="w-full max-h-[460px] object-contain" />
            <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
              <img src={left.objectUrl} alt="Before" className="w-full h-full object-contain" />
            </div>
            <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow" style={{ left: `${split}%` }} />
          </div>
          <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="w-full accent-blue-700" aria-label="Comparison slider" />
          <div className="flex justify-between text-xs font-mono text-slate-500">
            <span>Before: {formatBytes(left.file.size)} · {left.width}×{left.height}</span>
            <span>After: {formatBytes(right.file.size)} · {right.width}×{right.height}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// 6. IMAGE <-> BASE64 CONVERTER
export function ImageBase64Tool({ mode = 'to-base64' }: { mode?: 'to-base64' | 'from-base64' }) {
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const onFile = async (files: File[]) => {
    const f = files[0];
    const reader = new FileReader();
    reader.onload = () => setDataUrl(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  if (mode === 'to-base64') {
    return (
      <div className="space-y-4">
        <FileDropzone compact accept="image/*" title="Drop an image to encode as Base64 Data URL" onFiles={onFile} />
        {dataUrl && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => navigator.clipboard.writeText(dataUrl)} className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy Data URL</button>
              <button type="button" onClick={() => downloadText(dataUrl, 'image-base64.txt')} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Download .txt</button>
            </div>
            <textarea readOnly value={dataUrl} rows={8} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <textarea
        value={dataUrl}
        onChange={(e) => { setDataUrl(e.target.value.trim()); setError(null); }}
        rows={6}
        placeholder="Paste a Base64 Data URL (e.g. data:image/png;base64,...)"
        className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
      />
      {error && <div className="text-sm text-red-600">{error}</div>}
      {dataUrl.startsWith('data:image/') && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-4 flex justify-center">
            <img src={dataUrl} alt="Decoded" onError={() => setError('Invalid Base64 image data.')} className="max-h-72 object-contain" />
          </div>
          <button type="button" onClick={async () => downloadBlob(await (await fetch(dataUrl)).blob(), 'decoded-image.png')} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download Image</button>
        </div>
      )}
    </div>
  );
}

// 7. SVG TO PNG / JPG
export function SvgToImageTool() {
  const [svgFile, setSvgFile] = useState<File | null>(null);
  const [svgText, setSvgText] = useState('');
  const [scale, setScale] = useState(2);
  const [fmt, setFmt] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setError(null);
    try {
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid SVG markup.'));
        el.src = url;
      });
      const w = Math.max(16, (img.naturalWidth || 512) * scale);
      const h = Math.max(16, (img.naturalHeight || 512) * scale);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d')!;
      if (fmt === 'image/jpeg') { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const out = await canvasToBlob(c, fmt, 0.94);
      downloadBlob(out, `${sanitizeBaseName(svgFile?.name || 'graphic')}.${fmt === 'image/png' ? 'png' : 'jpg'}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'SVG rendering failed.');
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone compact accept=".svg,image/svg+xml" title="Drop an SVG file" onFiles={async (fs) => { setSvgFile(fs[0]); setSvgText(await fs[0].text()); }} />
      <textarea value={svgText} onChange={(e) => setSvgText(e.target.value)} rows={6} placeholder="Or paste <svg>...</svg> markup here" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
      <div className="flex flex-wrap gap-3">
        <select value={scale} onChange={(e) => setScale(Number(e.target.value))} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value={1}>1× Native size</option>
          <option value={2}>2× High DPI</option>
          <option value={4}>4× Ultra Sharp</option>
        </select>
        <select value={fmt} onChange={(e) => setFmt(e.target.value as 'image/png' | 'image/jpeg')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
          <option value="image/png">PNG (Transparent)</option>
          <option value="image/jpeg">JPG (White Background)</option>
        </select>
        <button type="button" onClick={handleExport} disabled={!svgText.trim()} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"><Download className="w-4 h-4" /> Convert & Download</button>
      </div>
      {error && <div className="flex items-center gap-2 text-sm text-red-600"><AlertCircle className="w-4 h-4" /> {error}</div>}
    </div>
  );
}

// 8. FAVICON GENERATOR (ZIP OF ALL STANDARD SIZES)
export function FaviconGeneratorTool() {
  const { loaded, load, reset } = useLoaded();
  const sizes = [16, 32, 48, 64, 180, 192, 512];
  const snippet = `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`;

  const downloadZip = async () => {
    if (!loaded) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    for (const s of sizes) {
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const srcRatio = loaded.width / loaded.height;
      let sx = 0; let sy = 0; let sw = loaded.width; let sh = loaded.height;
      if (srcRatio > 1) { sw = loaded.height; sx = (loaded.width - sw) / 2; }
      else { sh = loaded.width; sy = (loaded.height - sh) / 2; }
      ctx.drawImage(loaded.img, sx, sy, sw, sh, 0, 0, s, s);
      const blob = await canvasToBlob(c, 'image/png');
      const name = s === 180 ? 'apple-touch-icon.png' : `favicon-${s}x${s}.png`;
      zip.file(name, blob);
    }
    zip.file('html-snippet.txt', snippet);
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'filesaathi-favicons.zip');
  };

  if (!loaded) return <FileDropzone accept="image/*" title="Upload a square logo or icon image" formatsLabel="Generates 16, 32, 48, 64, 180, 192, and 512 px PNGs in a ZIP" onFiles={load} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        {sizes.slice(0, 5).map((s) => (
          <div key={s} className="text-center space-y-1">
            <img src={loaded.objectUrl} alt={`${s}px`} style={{ width: Math.min(72, Math.max(24, s)), height: Math.min(72, Math.max(24, s)) }} className="rounded border border-slate-200 dark:border-slate-700 object-cover mx-auto" />
            <div className="text-[11px] font-mono text-slate-500">{s}×{s}</div>
          </div>
        ))}
      </div>
      <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono overflow-x-auto">{snippet}</pre>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={downloadZip} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download Favicon Package (ZIP)</button>
        <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Reset</button>
      </div>
    </div>
  );
}

// 9. IMAGE UPSCALER & EXIF REMOVER
export function ImageExifAndUpscaleTool({ mode = 'exif' }: { mode?: 'exif' | 'upscale' }) {
  const { loaded, load, reset } = useLoaded();
  const [scale, setScale] = useState(2);
  const [fmt, setFmt] = useState<'image/jpeg' | 'image/png'>('image/jpeg');

  const handleSave = async () => {
    if (!loaded) return;
    const factor = mode === 'upscale' ? scale : 1;
    const c = document.createElement('canvas');
    c.width = Math.round(loaded.width * factor);
    c.height = Math.round(loaded.height * factor);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (fmt === 'image/jpeg') { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(loaded.img, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, fmt, 0.93);
    downloadBlob(blob, `${sanitizeBaseName(loaded.file.name)}-${mode === 'exif' ? 'clean-metadata' : `${scale}x`}.${fmt === 'image/png' ? 'png' : 'jpg'}`);
  };

  if (!loaded) return <FileDropzone accept="image/*" title={mode === 'exif' ? 'Drop an image to strip EXIF, camera & GPS metadata' : 'Drop an image to upscale resolution smoothly'} onFiles={load} />;

  return (
    <div className="space-y-4 max-w-lg">
      <div className="text-sm text-slate-600 dark:text-slate-400">Original: <strong>{loaded.width}×{loaded.height} px</strong> ({formatBytes(loaded.file.size)})</div>
      {mode === 'exif' ? (
        <p className="text-xs text-slate-500">Re-encoding through Canvas strips hidden EXIF tags (GPS coordinates, camera model, timestamps) while preserving visual pixels.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {[2, 3, 4].map((s) => (
            <button key={s} type="button" onClick={() => setScale(s)} className={`px-4 h-9 rounded-lg border text-xs font-mono cursor-pointer ${scale === s ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>
              {s}× ({loaded.width * s}×{loaded.height * s})
            </button>
          ))}
        </div>
      )}
      <select value={fmt} onChange={(e) => setFmt(e.target.value as 'image/jpeg' | 'image/png')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
        <option value="image/jpeg">JPG</option>
        <option value="image/png">PNG</option>
      </select>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={handleSave} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download Result</button>
        <button type="button" onClick={reset} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Reset</button>
      </div>
    </div>
  );
}
