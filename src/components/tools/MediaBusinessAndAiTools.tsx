import {
  AlertCircle,
  Copy,
  Download,
  Loader2,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import { buildInvoicePdf } from '../../lib/pdfEngine';
import { FileDropzone } from '../tool/FileDropzone';

function ErrBox({ msg }: { msg: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300"
    >
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{msg}</span>
    </div>
  );
}

function fmtSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

// 1. MEDIA INFO & VIDEO FRAME / THUMBNAIL EXTRACTOR
export function MediaInfoAndFrameTool({ mode = 'frame' }: { mode?: 'info' | 'frame' }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    duration: number;
    width?: number;
    height?: number;
    type: string;
    size: number;
  } | null>(null);
  const [seekTime, setSeekTime] = useState(0);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    };
  }, [url, capturedUrl]);

  const onFile = (files: File[]) => {
    const f = files[0];
    if (url) URL.revokeObjectURL(url);
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setFile(f);
    setMeta(null);
    setSeekTime(0);
    setUrl(URL.createObjectURL(f));
  };

  const isVideo = file ? file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name) : false;

  const captureFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (capturedUrl) URL.revokeObjectURL(capturedUrl);
        setCapturedUrl(URL.createObjectURL(blob));
      },
      format,
      0.92
    );
  };

  const downloadCaptured = () => {
    if (!capturedUrl || !file) return;
    const a = document.createElement('a');
    a.href = capturedUrl;
    a.download = `${sanitizeBaseName(file.name)}-frame-${Math.round(seekTime * 10)}ds.${format === 'image/png' ? 'png' : 'jpg'}`;
    a.click();
  };

  return (
    <div className="space-y-5">
      <FileDropzone
        accept={mode === 'frame' ? 'video/*' : 'video/*,audio/*'}
        title={mode === 'frame' ? 'Upload a video to extract high-resolution frames' : 'Upload a video or audio file to inspect metadata'}
        formatsLabel={mode === 'frame' ? 'MP4, WebM, MOV (browser-supported codecs)' : 'MP4, WebM, MP3, WAV, M4A, OGG'}
        onFiles={onFile}
      />

      {url && file && (
        <div className="space-y-4">
          {isVideo ? (
            <video
              ref={videoRef}
              src={url}
              controls
              className="w-full max-h-[380px] rounded-lg bg-black"
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                setMeta({
                  duration: el.duration,
                  width: el.videoWidth,
                  height: el.videoHeight,
                  type: file.type || 'video/*',
                  size: file.size,
                });
              }}
              onTimeUpdate={(e) => setSeekTime(e.currentTarget.currentTime)}
            />
          ) : (
            <audio
              src={url}
              controls
              className="w-full"
              onLoadedMetadata={(e) => {
                setMeta({
                  duration: e.currentTarget.duration,
                  type: file.type || 'audio/*',
                  size: file.size,
                });
              }}
            />
          )}

          {meta && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Duration</div>
                <div className="font-mono font-semibold text-sm">{fmtSeconds(meta.duration)}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">File Size</div>
                <div className="font-mono font-semibold text-sm">{formatBytes(meta.size)}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">MIME Type</div>
                <div className="font-mono font-semibold text-xs truncate">{meta.type}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">{meta.width ? 'Resolution' : 'Avg Bitrate'}</div>
                <div className="font-mono font-semibold text-sm">
                  {meta.width && meta.height
                    ? `${meta.width} × ${meta.height}`
                    : meta.duration > 0
                    ? `${Math.round((meta.size * 8) / meta.duration / 1000)} kbps`
                    : '—'}
                </div>
              </div>
            </div>
          )}

          {mode === 'frame' && isVideo && meta && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="vid-seek" className="block text-xs font-medium mb-1">
                    Seek Position: <span className="font-mono">{fmtSeconds(seekTime)}</span> / {fmtSeconds(meta.duration)}
                  </label>
                  <input
                    id="vid-seek"
                    type="range"
                    min={0}
                    max={meta.duration || 1}
                    step={0.05}
                    value={seekTime}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      setSeekTime(t);
                      if (videoRef.current) videoRef.current.currentTime = t;
                    }}
                    className="w-full"
                  />
                </div>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                  className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="image/png">PNG (lossless)</option>
                  <option value="image/jpeg">JPG (compact)</option>
                </select>
                <button
                  type="button"
                  onClick={captureFrame}
                  className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
                >
                  Capture Frame
                </button>
              </div>

              {capturedUrl && (
                <div className="space-y-2">
                  <img src={capturedUrl} alt="Captured video frame" className="max-h-72 rounded-lg border border-slate-200 dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={downloadCaptured}
                    className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Frame
                  </button>
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-slate-500">
            Note: Full format transcoding (e.g., MP4 ↔ WebM or H.265 re-encoding) requires FFmpeg.wasm or server-side FFmpeg and is intentionally not simulated here.
          </p>
        </div>
      )}
    </div>
  );
}

// 2. AUDIO WAVEFORM GENERATOR (Web Audio API → PNG)
export function AudioWaveformTool() {
  const [file, setFile] = useState<File | null>(null);
  const [stats, setStats] = useState<{ duration: number; sampleRate: number; channels: number } | null>(null);
  const [color, setColor] = useState('#1d4ed8');
  const [bg, setBg] = useState('#ffffff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);

  const drawWaveform = (buf: AudioBuffer, waveColor: string, bgColor: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = 1200;
    const height = 280;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    const data = buf.getChannelData(0);
    const step = Math.ceil(data.length / width);
    const mid = height / 2;
    ctx.fillStyle = waveColor;
    for (let x = 0; x < width; x++) {
      let min = 1;
      let max = -1;
      for (let j = 0; j < step; j++) {
        const val = data[x * step + j] || 0;
        if (val < min) min = val;
        if (val > max) max = val;
      }
      const top = (1 + min) * mid;
      const barH = Math.max(1, (max - min) * mid);
      ctx.fillRect(x, top, 1, barH);
    }
  };

  useEffect(() => {
    if (bufferRef.current) drawWaveform(bufferRef.current, color, bg);
  }, [color, bg]);

  const onFile = async (files: File[]) => {
    setBusy(true);
    setError(null);
    try {
      const f = files[0];
      setFile(f);
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await f.arrayBuffer());
      await ctx.close();
      bufferRef.current = buf;
      setStats({ duration: buf.duration, sampleRate: buf.sampleRate, channels: buf.numberOfChannels });
      window.setTimeout(() => drawWaveform(buf, color, bg), 0);
    } catch {
      setError('Could not decode this audio file in your browser.');
    } finally {
      setBusy(false);
    }
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !file) return;
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${sanitizeBaseName(file.name)}-waveform.png`);
    }, 'image/png');
  };

  return (
    <div className="space-y-5">
      <FileDropzone
        accept="audio/*"
        title="Upload an audio file to render its waveform"
        formatsLabel="MP3, WAV, OGG, M4A · Decoded locally via Web Audio API"
        onFiles={onFile}
      />

      {busy && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Decoding audio…
        </div>
      )}
      {error && <ErrBox msg={error} />}

      {stats && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Duration</div>
              <div className="font-mono font-semibold text-sm">{fmtSeconds(stats.duration)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Sample Rate</div>
              <div className="font-mono font-semibold text-sm">{stats.sampleRate} Hz</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Channels</div>
              <div className="font-mono font-semibold text-sm">{stats.channels === 1 ? 'Mono' : `${stats.channels} (Stereo)`}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2">
              Wave Color <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
            <label className="inline-flex items-center gap-2">
              Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </label>
            <button
              type="button"
              onClick={downloadPng}
              className="ml-auto h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download Waveform PNG
            </button>
          </div>

          <canvas ref={canvasRef} className="w-full rounded-lg border border-slate-200 dark:border-slate-800" />
        </div>
      )}
    </div>
  );
}

// 3. AUDIO CUTTER, TRIMMER, GAIN & FADE (Web Audio API → 16-bit PCM WAV)
function encodeWav(buffer: AudioBuffer, startSample: number, endSample: number, gain: number, fadeInSec: number, fadeOutSec: number): Blob {
  const numCh = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const length = Math.max(1, endSample - startSample);
  const fadeInSamples = Math.min(length, Math.floor(fadeInSec * sr));
  const fadeOutSamples = Math.min(length, Math.floor(fadeOutSec * sr));
  const bytesPerSample = 2;
  const dataBytes = length * numCh * bytesPerSample;
  const ab = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(ab);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * numCh * bytesPerSample, true);
  view.setUint16(32, numCh * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const channels = Array.from({ length: numCh }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    let env = gain;
    if (fadeInSamples > 0 && i < fadeInSamples) env *= i / fadeInSamples;
    if (fadeOutSamples > 0 && i >= length - fadeOutSamples) env *= (length - i) / fadeOutSamples;
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][startSample + i] * env));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export function AudioCutterTool() {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [gain, setGain] = useState(1);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [outBlob, setOutBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);

  useEffect(() => {
    return () => { if (outUrl) URL.revokeObjectURL(outUrl); };
  }, [outUrl]);

  const onFile = async (files: File[]) => {
    setBusy(true);
    setError(null);
    setOutBlob(null);
    if (outUrl) URL.revokeObjectURL(outUrl);
    setOutUrl(null);
    try {
      const f = files[0];
      setFile(f);
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await f.arrayBuffer());
      await ctx.close();
      bufferRef.current = buf;
      setDuration(buf.duration);
      setStartSec(0);
      setEndSec(Number(buf.duration.toFixed(2)));
    } catch {
      setError('Could not decode this audio file. Try MP3, WAV, OGG, or M4A.');
    } finally {
      setBusy(false);
    }
  };

  const renderWav = () => {
    const buf = bufferRef.current;
    if (!buf) return;
    if (endSec <= startSec) {
      setError('End time must be greater than start time.');
      return;
    }
    setError(null);
    const startSample = Math.floor(Math.max(0, startSec) * buf.sampleRate);
    const endSample = Math.min(buf.length, Math.floor(endSec * buf.sampleRate));
    const blob = encodeWav(buf, startSample, endSample, gain, fadeIn, fadeOut);
    if (outUrl) URL.revokeObjectURL(outUrl);
    setOutBlob(blob);
    setOutUrl(URL.createObjectURL(blob));
  };

  return (
    <div className="space-y-5">
      <FileDropzone
        accept="audio/*"
        title="Upload an audio file to trim, boost volume, and fade"
        formatsLabel="MP3, WAV, OGG, M4A · Exports valid 16-bit PCM WAV"
        onFiles={onFile}
      />

      {busy && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Loading audio buffer…
        </div>
      )}
      {error && <ErrBox msg={error} />}

      {duration > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ac-start" className="block text-xs font-medium mb-1">Start (sec, max {duration.toFixed(1)})</label>
              <input
                id="ac-start"
                type="number"
                min={0}
                max={duration}
                step={0.1}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="ac-end" className="block text-xs font-medium mb-1">End (sec)</label>
              <input
                id="ac-end"
                type="number"
                min={0}
                max={duration}
                step={0.1}
                value={endSec}
                onChange={(e) => setEndSec(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="ac-gain" className="block text-xs font-medium mb-1">Volume Gain: <span className="font-mono">{Math.round(gain * 100)}%</span></label>
              <input
                id="ac-gain"
                type="range"
                min={0.1}
                max={3}
                step={0.05}
                value={gain}
                onChange={(e) => setGain(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
            <div>
              <label htmlFor="ac-fi" className="block text-xs font-medium mb-1">Fade In (sec)</label>
              <input
                id="ac-fi"
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={fadeIn}
                onChange={(e) => setFadeIn(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="ac-fo" className="block text-xs font-medium mb-1">Fade Out (sec)</label>
              <input
                id="ac-fo"
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={fadeOut}
                onChange={(e) => setFadeOut(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={renderWav}
                className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
              >
                Export Clip (.wav)
              </button>
            </div>
          </div>

          {outUrl && outBlob && file && (
            <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 space-y-3">
              <audio src={outUrl} controls className="w-full" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-emerald-800 dark:text-emerald-300">
                  Clip length: {fmtSeconds(Math.max(0, endSec - startSec))} · Size: {formatBytes(outBlob.size)}
                </span>
                <button
                  type="button"
                  onClick={() => downloadBlob(outBlob, `${sanitizeBaseName(file.name)}-clip.wav`)}
                  className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download WAV
                </button>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Note: Outputs lossless uncompressed 16-bit PCM WAV locally. MP3/AAC encoding requires FFmpeg.wasm or server-side encoding.
          </p>
        </div>
      )}
    </div>
  );
}

// 4. BARCODE GENERATOR (JsBarcode → SVG & PNG)
export function BarcodeGeneratorTool() {
  const [value, setValue] = useState('FS-2027-001');
  const [format, setFormat] = useState<'CODE128' | 'EAN13' | 'CODE39' | 'UPC' | 'ITF14'>('CODE128');
  const [showText, setShowText] = useState(true);
  const [lineColor, setLineColor] = useState('#0f172a');
  const [error, setError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let active = true;
    import('jsbarcode').then((mod) => {
      if (!active || !svgRef.current) return;
      const JsBarcode = mod.default;
      try {
        JsBarcode(svgRef.current, value || ' ', {
          format,
          displayValue: showText,
          lineColor,
          background: '#ffffff',
          margin: 14,
          height: 80,
          width: 2,
        });
        setError(null);
      } catch {
        setError(`Value "${value}" is not valid for ${format} format.`);
      }
    });
    return () => { active = false; };
  }, [value, format, showText, lineColor]);

  const downloadSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    downloadText(xml, `barcode-${sanitizeBaseName(value)}.svg`, 'image/svg+xml;charset=utf-8');
  };

  const downloadPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(400, img.width * 2);
      c.height = Math.max(160, img.height * 2);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((blob) => {
          if (blob) downloadBlob(blob, `barcode-${sanitizeBaseName(value)}.png`);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sm:col-span-2">
          <label htmlFor="bc-val" className="block text-xs font-medium mb-1">Barcode Data</label>
          <input
            id="bc-val"
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
        </div>
        <div>
          <label htmlFor="bc-fmt" className="block text-xs font-medium mb-1">Symbology</label>
          <select
            id="bc-fmt"
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            <option value="CODE128">CODE128 (alphanumeric)</option>
            <option value="CODE39">CODE39 (alphanumeric)</option>
            <option value="EAN13">EAN-13 (12 or 13 digits)</option>
            <option value="UPC">UPC-A (11 or 12 digits)</option>
            <option value="ITF14">ITF-14 (13 or 14 digits)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} />
          Show text label
        </label>
        <label className="inline-flex items-center gap-2">
          Bar Color <input type="color" value={lineColor} onChange={(e) => setLineColor(e.target.value)} />
        </label>
      </div>

      {error && <ErrBox msg={error} />}

      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white flex justify-center overflow-x-auto">
        <svg ref={svgRef} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadPng}
          disabled={Boolean(error)}
          className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" /> Download PNG
        </button>
        <button
          type="button"
          onClick={downloadSvg}
          disabled={Boolean(error)}
          className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" /> Download SVG
        </button>
      </div>
    </div>
  );
}

// 5. INVOICE / QUOTATION / RECEIPT GENERATOR (Print + PDF Export)
interface LineItem {
  description: string;
  qty: number;
  rate: number;
}

export function InvoiceGeneratorTool() {
  const [docType, setDocType] = useState<'INVOICE' | 'QUOTATION' | 'RECEIPT'>('INVOICE');
  const [docNo, setDocNo] = useState('INV-001');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fromName, setFromName] = useState('Your Business Name');
  const [fromAddress, setFromAddress] = useState('123 Market Road, City');
  const [toName, setToName] = useState('Client Name');
  const [toAddress, setToAddress] = useState('456 Station Avenue, City');
  const [currency, setCurrency] = useState('₹');
  const [taxPct, setTaxPct] = useState(18);
  const [discountPct, setDiscountPct] = useState(0);
  const [notes, setNotes] = useState('Thank you for your business.');
  const [items, setItems] = useState<LineItem[]>([
    { description: 'Consulting & Document Prep', qty: 1, rate: 2500 },
  ]);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
  const discount = subtotal * ((Number(discountPct) || 0) / 100);
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * ((Number(taxPct) || 0) / 100);
  const total = taxable + tax;

  const exportPdf = async () => {
    setBusy(true);
    setPdfError(null);
    try {
      const bytes = await buildInvoicePdf({
        docType,
        docNo,
        date,
        fromName,
        fromAddress,
        toName,
        toAddress,
        currency,
        taxPct,
        discountPct,
        notes,
        items,
      });
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(docNo)}.pdf`);
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : 'Unable to generate invoice PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['INVOICE', 'QUOTATION', 'RECEIPT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setDocType(t)}
                className={`h-9 rounded-lg text-xs font-medium border cursor-pointer ${
                  docType === t ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="₹">INR (₹)</option>
              <option value="$">USD ($)</option>
              <option value="€">EUR (€)</option>
              <option value="£">GBP (£)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" value={docNo} onChange={(e) => setDocNo(e.target.value)} placeholder="Doc No." className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <input type="text" value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="From name" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <input type="text" value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Client name" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <input type="text" value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} placeholder="From address" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <input type="text" value={toAddress} onChange={(e) => setToAddress(e.target.value)} placeholder="Client address" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={it.description}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                  placeholder="Item description"
                  className="col-span-12 sm:col-span-6 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <input
                  type="number"
                  value={it.qty}
                  min={0}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) } : x)))}
                  aria-label="Quantity"
                  className="col-span-4 sm:col-span-2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
                <input
                  type="number"
                  value={it.rate}
                  min={0}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, rate: Number(e.target.value) } : x)))}
                  aria-label="Rate"
                  className="col-span-6 sm:col-span-3 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                  aria-label="Remove line item"
                  className="col-span-2 sm:col-span-1 text-slate-400 hover:text-red-600 cursor-pointer flex justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setItems((p) => [...p, { description: 'Service Item', qty: 1, rate: 0 }])}
              className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Line Item
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium mb-1">Tax (%)</label>
              <input type="number" value={taxPct} min={0} max={100} onChange={(e) => setTaxPct(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Discount (%)</label>
              <input type="number" value={discountPct} min={0} max={100} onChange={(e) => setDiscountPct(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            </div>
          </div>

          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment notes…" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />

          {pdfError && <ErrBox msg={pdfError} />}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={exportPdf}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
          </div>
        </div>

        {/* Live Print Preview */}
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white text-slate-900 p-6 space-y-5 shadow-sm print:border-0 print:shadow-none">
          <div className="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-xl font-bold text-blue-700 tracking-tight">{docType}</h3>
              <p className="text-xs text-slate-500 font-mono">#{docNo}</p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div className="font-semibold">Date</div>
              <div className="font-mono">{date}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">From</div>
              <div className="font-semibold mt-0.5">{fromName}</div>
              <div className="text-slate-600">{fromAddress}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-400">Bill To</div>
              <div className="font-semibold mt-0.5">{toName}</div>
              <div className="text-slate-600">{toAddress}</div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[320px]">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="p-2">Description</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Rate</th>
                  <th className="p-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={idx} className="border-b border-slate-100">
                    <td className="p-2">{it.description}</td>
                    <td className="p-2 text-right font-mono">{it.qty}</td>
                    <td className="p-2 text-right font-mono">{currency}{Number(it.rate).toFixed(2)}</td>
                    <td className="p-2 text-right font-mono">{currency}{((Number(it.qty) || 0) * (Number(it.rate) || 0)).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ml-auto max-w-[220px] space-y-1 text-xs">
            <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{currency}{subtotal.toFixed(2)}</span></div>
            {discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount ({discountPct}%)</span><span className="font-mono">-{currency}{discount.toFixed(2)}</span></div>}
            <div className="flex justify-between"><span>Tax ({taxPct}%)</span><span className="font-mono">{currency}{tax.toFixed(2)}</span></div>
            <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1.5 text-blue-700">
              <span>Total</span><span className="font-mono">{currency}{total.toFixed(2)}</span>
            </div>
          </div>
          {notes && <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">{notes}</p>}
        </div>
      </div>
    </div>
  );
}

// 6. FINANCE CALCULATORS (Interest, Profit/Loss, Margin/Markup, Tip/Split, Salary)
export function FinanceCalculatorsTool({
  defaultTab = 'interest',
}: {
  defaultTab?: 'interest' | 'profit' | 'margin' | 'tip' | 'salary';
}) {
  const [tab, setTab] = useState(defaultTab);
  // Interest
  const [principal, setPrincipal] = useState(10000);
  const [rate, setRate] = useState(8);
  const [years, setYears] = useState(3);
  const [freq, setFreq] = useState(12);
  // Profit / Margin
  const [cost, setCost] = useState(500);
  const [selling, setSelling] = useState(650);
  // Tip
  const [bill, setBill] = useState(1200);
  const [tipPct, setTipPct] = useState(10);
  const [people, setPeople] = useState(4);
  // Salary
  const [annual, setAnnual] = useState(600000);
  const [hoursPerWeek, setHoursPerWeek] = useState(40);

  const simpleI = (principal * rate * years) / 100;
  const compoundAmt = principal * Math.pow(1 + rate / 100 / freq, freq * years);
  const profit = selling - cost;
  const profitPct = cost > 0 ? (profit / cost) * 100 : 0;
  const marginPct = selling > 0 ? (profit / selling) * 100 : 0;
  const tipAmt = bill * (tipPct / 100);
  const billTotal = bill + tipAmt;
  const perPerson = people > 0 ? billTotal / people : billTotal;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'interest' as const, label: 'Simple & Compound Interest' },
          { id: 'profit' as const, label: 'Profit & Loss' },
          { id: 'margin' as const, label: 'Margin & Markup' },
          { id: 'tip' as const, label: 'Tip & Split Bill' },
          { id: 'salary' as const, label: 'Salary & Hourly Wage' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-9 px-3.5 rounded-lg text-xs font-medium border cursor-pointer ${
              tab === t.id ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'interest' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-xs font-medium">Principal
              <input type="number" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Annual Rate (%)
              <input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Time (Years)
              <input type="number" step="0.5" value={years} onChange={(e) => setYears(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Compounding
              <select value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm">
                <option value={1}>Yearly</option>
                <option value={4}>Quarterly</option>
                <option value={12}>Monthly</option>
                <option value={365}>Daily</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Simple Interest</div>
              <div className="text-xl font-bold font-mono">{simpleI.toFixed(2)}</div>
              <div className="text-xs text-slate-500 font-mono">Total: {(principal + simpleI).toFixed(2)}</div>
            </div>
            <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30">
              <div className="text-xs text-blue-700 dark:text-blue-300">Compound Interest</div>
              <div className="text-xl font-bold font-mono text-blue-800 dark:text-blue-200">{(compoundAmt - principal).toFixed(2)}</div>
              <div className="text-xs text-blue-700/80 dark:text-blue-300 font-mono">Total: {compoundAmt.toFixed(2)}</div>
            </div>
          </div>
        </div>
      )}

      {(tab === 'profit' || tab === 'margin') && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <label className="text-xs font-medium">Cost Price
              <input type="number" value={cost} onChange={(e) => setCost(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Selling Price
              <input type="number" value={selling} onChange={(e) => setSelling(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{profit >= 0 ? 'Profit' : 'Loss'}</div>
              <div className={`text-xl font-bold font-mono ${profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                {Math.abs(profit).toFixed(2)}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Markup % (on cost)</div>
              <div className="text-xl font-bold font-mono">{profitPct.toFixed(2)}%</div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Gross Margin % (on revenue)</div>
              <div className="text-xl font-bold font-mono">{marginPct.toFixed(2)}%</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'tip' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-lg">
            <label className="text-xs font-medium">Bill Amount
              <input type="number" value={bill} onChange={(e) => setBill(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Tip (%)
              <input type="number" value={tipPct} onChange={(e) => setTipPct(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Split Between
              <input type="number" min={1} value={people} onChange={(e) => setPeople(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-lg">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Tip</div>
              <div className="text-lg font-bold font-mono">{tipAmt.toFixed(2)}</div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Total</div>
              <div className="text-lg font-bold font-mono">{billTotal.toFixed(2)}</div>
            </div>
            <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30">
              <div className="text-xs text-blue-700 dark:text-blue-300">Per Person</div>
              <div className="text-lg font-bold font-mono">{perPerson.toFixed(2)}</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'salary' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <label className="text-xs font-medium">Annual Salary
              <input type="number" value={annual} onChange={(e) => setAnnual(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
            <label className="text-xs font-medium">Hours / Week
              <input type="number" min={1} value={hoursPerWeek} onChange={(e) => setHoursPerWeek(Number(e.target.value))} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Monthly', val: annual / 12 },
              { label: 'Weekly', val: annual / 52 },
              { label: 'Daily (5-day wk)', val: annual / 260 },
              { label: 'Hourly', val: annual / (52 * Math.max(1, hoursPerWeek)) },
            ].map((item) => (
              <div key={item.label} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">{item.label}</div>
                <div className="text-lg font-bold font-mono">{item.val.toFixed(2)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 7. UNIVERSAL UNIT CONVERTER
const UNIT_GROUPS: Record<string, Record<string, number>> = {
  length: { Meter: 1, Kilometer: 1000, Centimeter: 0.01, Millimeter: 0.001, Mile: 1609.344, Yard: 0.9144, Foot: 0.3048, Inch: 0.0254 },
  weight: { Kilogram: 1, Gram: 0.001, Milligram: 0.000001, Tonne: 1000, Pound: 0.45359237, Ounce: 0.02834952 },
  area: { 'Sq Meter': 1, 'Sq Kilometer': 1e6, Hectare: 10000, Acre: 4046.8564, 'Sq Foot': 0.092903, 'Sq Yard': 0.836127 },
  volume: { Liter: 1, Milliliter: 0.001, 'Cubic Meter': 1000, 'US Gallon': 3.78541, Cup: 0.236588 },
  speed: { 'm/s': 1, 'km/h': 0.2777778, mph: 0.44704, knot: 0.514444 },
  data: { Byte: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 },
};

export function UnitConverterTool() {
  const [group, setGroup] = useState<string>('length');
  const [value, setValue] = useState(1);
  const [fromUnit, setFromUnit] = useState('Meter');

  const isTemp = group === 'temperature';
  const units = isTemp ? ['Celsius', 'Fahrenheit', 'Kelvin'] : Object.keys(UNIT_GROUPS[group]);
  const safeFrom = units.includes(fromUnit) ? fromUnit : units[0];

  const results = useMemo(() => {
    if (isTemp) {
      let c = value;
      if (safeFrom === 'Fahrenheit') c = ((value - 32) * 5) / 9;
      if (safeFrom === 'Kelvin') c = value - 273.15;
      return [
        { unit: 'Celsius', val: c },
        { unit: 'Fahrenheit', val: (c * 9) / 5 + 32 },
        { unit: 'Kelvin', val: c + 273.15 },
      ];
    }
    const base = value * UNIT_GROUPS[group][safeFrom];
    return units.map((u) => ({ unit: u, val: base / UNIT_GROUPS[group][u] }));
  }, [group, value, safeFrom, isTemp, units]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[...Object.keys(UNIT_GROUPS), 'temperature'].map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => { setGroup(g); setFromUnit(g === 'temperature' ? 'Celsius' : Object.keys(UNIT_GROUPS[g])[0]); }}
            className={`h-9 px-3.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
              group === g ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 max-w-lg">
        <input
          type="number"
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          className="flex-1 min-w-[140px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
        />
        <select
          value={safeFrom}
          onChange={(e) => setFromUnit(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
        >
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {results.map((r) => (
          <div key={r.unit} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">{r.unit}</div>
            <div className="font-mono font-semibold text-sm mt-0.5 break-all">
              {Number.isInteger(r.val) ? r.val : Number(r.val.toPrecision(7))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 8. TIMEZONE CONVERTER (Intl.DateTimeFormat IANA)
const ZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function TimezoneConverterTool() {
  const [dt, setDt] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const baseDate = useMemo(() => new Date(dt), [dt]);

  return (
    <div className="space-y-5">
      <div className="max-w-sm">
        <label htmlFor="tz-input" className="block text-xs font-medium mb-1">Local Date &amp; Time</label>
        <input
          id="tz-input"
          type="datetime-local"
          value={dt}
          onChange={(e) => setDt(e.target.value)}
          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ZONES.map((z) => {
          const formatted = Number.isNaN(baseDate.getTime())
            ? '—'
            : new Intl.DateTimeFormat('en-IN', {
                timeZone: z,
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(baseDate);
          return (
            <div key={z} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">{z.replace('_', ' ')}</div>
              <div className="font-mono text-sm mt-1">{formatted}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 9. BULK UUID GENERATOR
export function UuidGeneratorTool() {
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(false);
  const [uuids, setUuids] = useState<string[]>(() => Array.from({ length: 5 }, () => crypto.randomUUID()));

  const regenerate = () => {
    const n = Math.max(1, Math.min(200, count));
    setUuids(Array.from({ length: n }, () => crypto.randomUUID()));
  };

  const formatted = uuids.map((u) => (uppercase ? u.toUpperCase() : u)).join('\n');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="uuid-cnt" className="block text-xs font-medium mb-1">Count (1–200)</label>
          <input
            id="uuid-cnt"
            type="number"
            min={1}
            max={200}
            value={count}
            onChange={(e) => setCount(Number(e.target.value) || 1)}
            className="w-28 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs mb-2.5 cursor-pointer">
          <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
          Uppercase
        </label>
        <button
          type="button"
          onClick={regenerate}
          className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
        >
          Generate UUIDs (v4)
        </button>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(formatted)}
          className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-4 h-4" /> Copy All
        </button>
        <button
          type="button"
          onClick={() => downloadText(formatted, 'uuids.txt')}
          className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4" /> .txt
        </button>
      </div>
      <textarea
        readOnly
        rows={Math.min(14, Math.max(5, uuids.length))}
        value={formatted}
        className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs leading-relaxed"
      />
    </div>
  );
}

// 10. STOPWATCH & COUNTDOWN TIMER
export function StopwatchTimerTool() {
  const [mode, setMode] = useState<'stopwatch' | 'timer'>('stopwatch');
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const [timerMinutes, setTimerMinutes] = useState(5);
  const [timerSecLeft, setTimerSecLeft] = useState(300);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    if (mode === 'stopwatch') {
      startRef.current = performance.now() - elapsedMs;
      const id = window.setInterval(() => {
        setElapsedMs(performance.now() - startRef.current);
      }, 37);
      return () => window.clearInterval(id);
    }
    const id = window.setInterval(() => {
      setTimerSecLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatSw = (ms: number) => {
    const totalS = Math.floor(ms / 1000);
    const m = Math.floor(totalS / 60);
    const s = totalS % 60;
    const h = Math.floor(m / 60);
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-5 max-w-lg">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setRunning(false); setMode('stopwatch'); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium border cursor-pointer ${mode === 'stopwatch' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}
        >
          Stopwatch
        </button>
        <button
          type="button"
          onClick={() => { setRunning(false); setMode('timer'); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium border cursor-pointer ${mode === 'timer' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}
        >
          Countdown Timer
        </button>
      </div>

      {mode === 'timer' && !running && (
        <div className="flex items-end gap-3">
          <label className="text-xs font-medium">Minutes
            <input
              type="number"
              min={1}
              max={600}
              value={timerMinutes}
              onChange={(e) => {
                const m = Math.max(1, Number(e.target.value) || 1);
                setTimerMinutes(m);
                setTimerSecLeft(m * 60);
              }}
              className="mt-1 block w-28 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
            />
          </label>
        </div>
      )}

      <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-center">
        <div className="font-mono text-4xl sm:text-5xl font-bold tabular-nums text-slate-900 dark:text-white">
          {mode === 'stopwatch'
            ? formatSw(elapsedMs)
            : `${String(Math.floor(timerSecLeft / 60)).padStart(2, '0')}:${String(timerSecLeft % 60).padStart(2, '0')}`}
        </div>
        {mode === 'timer' && timerSecLeft === 0 && (
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-2">Timer finished.</div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {running ? 'Pause' : 'Start'}
        </button>
        {mode === 'stopwatch' && (
          <button
            type="button"
            disabled={!running && elapsedMs === 0}
            onClick={() => setLaps((prev) => [elapsedMs, ...prev])}
            className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-40 cursor-pointer"
          >
            Lap
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            if (mode === 'stopwatch') { setElapsedMs(0); setLaps([]); }
            else setTimerSecLeft(timerMinutes * 60);
          }}
          className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" /> Reset
        </button>
      </div>

      {mode === 'stopwatch' && laps.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-48 overflow-y-auto">
          {laps.map((l, i) => (
            <div key={i} className="flex justify-between px-3.5 py-2 text-xs font-mono">
              <span className="text-slate-500">Lap {laps.length - i}</span>
              <span>{formatSw(l)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
