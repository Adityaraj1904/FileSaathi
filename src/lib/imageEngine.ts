export interface LoadedImage {
  file: File;
  img: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
  mime: string;
}

export async function loadImageFile(file: File): Promise<LoadedImage> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name)) {
    throw new Error('Please upload a valid image file (JPG, PNG, WebP, GIF, or BMP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This image could not be decoded. The file may be corrupted or unsupported.'));
      el.src = objectUrl;
    });
    return {
      file,
      img,
      objectUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      mime: file.type || 'image/jpeg',
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode the processed image. Try a smaller dimension or different format.'));
          return;
        }
        resolve(blob);
      },
      mime,
      mime === 'image/png' ? undefined : quality
    );
  });
}

export interface RenderImageOptions {
  width?: number;
  height?: number;
  crop?: { x: number; y: number; w: number; h: number };
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  quality?: number;
  backgroundColor?: string;
  rotationDeg?: number;
  flipX?: boolean;
  flipY?: boolean;
}

export async function renderImage(
  loaded: LoadedImage,
  opts: RenderImageOptions
): Promise<{ blob: Blob; width: number; height: number; dataUrl: string }> {
  const sx = opts.crop ? Math.max(0, Math.round(opts.crop.x)) : 0;
  const sy = opts.crop ? Math.max(0, Math.round(opts.crop.y)) : 0;
  const sw = opts.crop ? Math.max(1, Math.round(opts.crop.w)) : loaded.width;
  const sh = opts.crop ? Math.max(1, Math.round(opts.crop.h)) : loaded.height;

  const baseW = Math.max(1, Math.round(opts.width ?? sw));
  const baseH = Math.max(1, Math.round(opts.height ?? sh));

  const angle = (((opts.rotationDeg ?? 0) % 360) + 360) % 360;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const outW = Math.max(1, Math.round(baseW * cos + baseH * sin));
  const outH = Math.max(1, Math.round(baseW * sin + baseH * cos));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');

  if (opts.mime === 'image/jpeg' || (opts.backgroundColor && opts.backgroundColor !== 'transparent')) {
    ctx.fillStyle = opts.backgroundColor && opts.backgroundColor !== 'transparent' ? opts.backgroundColor : '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.translate(outW / 2, outH / 2);
  if (angle !== 0) ctx.rotate(rad);
  ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
  ctx.drawImage(loaded.img, sx, sy, sw, sh, -baseW / 2, -baseH / 2, baseW, baseH);

  const blob = await canvasToBlob(canvas, opts.mime, opts.quality ?? 0.85);
  return {
    blob,
    width: outW,
    height: outH,
    dataUrl: canvas.toDataURL(opts.mime, opts.mime === 'image/png' ? undefined : opts.quality ?? 0.85),
  };
}

export interface ExactSizeResult {
  blob: Blob;
  width: number;
  height: number;
  qualityUsed: number;
  reachedTarget: boolean;
  attempts: number;
  note: string;
}

/**
 * Iteratively compresses an image (binary search over quality, then gradual downscale if needed)
 * to fit under maxBytes while preserving maximum usable clarity.
 */
export async function compressToExactSize(
  loaded: LoadedImage,
  opts: {
    targetMaxBytes: number;
    mime: 'image/jpeg' | 'image/webp';
    width?: number;
    height?: number;
    crop?: { x: number; y: number; w: number; h: number };
    backgroundColor?: string;
    allowDownscale?: boolean;
    customCanvas?: HTMLCanvasElement;
  }
): Promise<ExactSizeResult> {
  const target = Math.max(2048, opts.targetMaxBytes);
  const srcCanvas = opts.customCanvas ?? (() => {
    const sx = opts.crop ? Math.max(0, Math.round(opts.crop.x)) : 0;
    const sy = opts.crop ? Math.max(0, Math.round(opts.crop.y)) : 0;
    const sw = opts.crop ? Math.max(1, Math.round(opts.crop.w)) : loaded.width;
    const sh = opts.crop ? Math.max(1, Math.round(opts.crop.h)) : loaded.height;
    const w = Math.max(1, Math.round(opts.width ?? sw));
    const h = Math.max(1, Math.round(opts.height ?? sh));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = opts.backgroundColor || '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.img, sx, sy, sw, sh, 0, 0, w, h);
    return c;
  })();

  let attempts = 0;

  async function searchQuality(canvas: HTMLCanvasElement) {
    let low = 0.08;
    let high = 0.96;
    let bestBlob: Blob | null = null;
    let bestQ = 0.08;
    let smallestBlob: Blob | null = null;

    // First test high quality
    attempts += 1;
    const maxBlob = await canvasToBlob(canvas, opts.mime, high);
    if (maxBlob.size <= target) {
      return { blob: maxBlob, quality: high, reached: true };
    }
    smallestBlob = maxBlob;

    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      attempts += 1;
      const candidate = await canvasToBlob(canvas, opts.mime, mid);
      if (candidate.size < smallestBlob.size) {
        smallestBlob = candidate;
      }
      if (candidate.size <= target) {
        bestBlob = candidate;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (bestBlob) {
      return { blob: bestBlob, quality: bestQ, reached: true };
    }

    // Final floor attempt at minimum usable quality
    attempts += 1;
    const minBlob = await canvasToBlob(canvas, opts.mime, 0.06);
    if (minBlob.size <= target) {
      return { blob: minBlob, quality: 0.06, reached: true };
    }
    return { blob: minBlob.size < smallestBlob.size ? minBlob : smallestBlob, quality: 0.06, reached: false };
  }

  let currentCanvas = srcCanvas;
  let result = await searchQuality(currentCanvas);

  if (!result.reached && opts.allowDownscale) {
    let scale = 0.85;
    while (!result.reached && scale >= 0.25 && currentCanvas.width > 160 && currentCanvas.height > 120) {
      const nextW = Math.max(80, Math.round(srcCanvas.width * scale));
      const nextH = Math.max(80, Math.round(srcCanvas.height * scale));
      const scaled = document.createElement('canvas');
      scaled.width = nextW;
      scaled.height = nextH;
      const sctx = scaled.getContext('2d')!;
      sctx.fillStyle = opts.backgroundColor || '#FFFFFF';
      sctx.fillRect(0, 0, nextW, nextH);
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(srcCanvas, 0, 0, nextW, nextH);
      currentCanvas = scaled;
      result = await searchQuality(currentCanvas);
      scale -= 0.15;
    }
  }

  const reached = result.reached;
  const note = reached
    ? currentCanvas.width !== srcCanvas.width
      ? `Target met by combining quality tuning (${Math.round(result.quality * 100)}%) and resizing to ${currentCanvas.width}×${currentCanvas.height} px.`
      : `Target met at ${Math.round(result.quality * 100)}% quality while keeping exact ${currentCanvas.width}×${currentCanvas.height} px dimensions.`
    : `Smallest achievable size without severe distortion is ${(result.blob.size / 1024).toFixed(1)} KB. Consider enabling dimension downscaling or cropping tighter.`;

  return {
    blob: result.blob,
    width: currentCanvas.width,
    height: currentCanvas.height,
    qualityUsed: result.quality,
    reachedTarget: reached,
    attempts,
    note,
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function replaceBackgroundColor(
  loaded: LoadedImage,
  targetRgb: [number, number, number],
  replacementHex: string | 'transparent',
  tolerance: number,
  softness: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = loaded.width;
  canvas.height = loaded.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(loaded.img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;

  const isTransparent = replacementHex === 'transparent';
  const [rr, rg, rb] = isTransparent ? [255, 255, 255] : hexToRgb(replacementHex);
  const [tr, tg, tb] = targetRgb;

  const maxDist = Math.max(1, tolerance * 2.55);
  const feather = Math.max(1, softness * 2.0);

  for (let i = 0; i < d.length; i += 4) {
    const dr = d[i] - tr;
    const dg = d[i + 1] - tg;
    const db = d[i + 2] - tb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);

    if (dist <= maxDist) {
      if (isTransparent) {
        d[i + 3] = 0;
      } else {
        d[i] = rr;
        d[i + 1] = rg;
        d[i + 2] = rb;
        d[i + 3] = 255;
      }
    } else if (dist <= maxDist + feather) {
      const alpha = (dist - maxDist) / feather;
      if (isTransparent) {
        d[i + 3] = Math.round(d[i + 3] * alpha);
      } else {
        d[i] = Math.round(rr * (1 - alpha) + d[i] * alpha);
        d[i + 1] = Math.round(rg * (1 - alpha) + d[i + 1] * alpha);
        d[i + 2] = Math.round(rb * (1 - alpha) + d[i + 2] * alpha);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export function applyWatermarkToCanvas(
  loaded: LoadedImage,
  opts: {
    text: string;
    color: string;
    opacity: number;
    fontSize: number;
    angleDeg: number;
    position: 'center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'tile';
  }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = loaded.width;
  canvas.height = loaded.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(loaded.img, 0, 0);

  if (!opts.text.trim()) return canvas;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opts.opacity));
  ctx.fillStyle = opts.color;
  ctx.font = `600 ${opts.fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'middle';

  const pad = Math.max(20, Math.round(opts.fontSize * 0.8));
  const rad = (opts.angleDeg * Math.PI) / 180;

  if (opts.position === 'tile') {
    const metrics = ctx.measureText(opts.text);
    const stepX = Math.max(metrics.width + opts.fontSize * 2.5, 180);
    const stepY = Math.max(opts.fontSize * 4, 120);
    ctx.textAlign = 'center';
    for (let y = -canvas.height; y < canvas.height * 2; y += stepY) {
      for (let x = -canvas.width; x < canvas.width * 2; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rad);
        ctx.fillText(opts.text, 0, 0);
        ctx.restore();
      }
    }
  } else {
    let x = canvas.width / 2;
    let y = canvas.height / 2;
    if (opts.position === 'center') {
      ctx.textAlign = 'center';
    } else if (opts.position === 'bottom-right') {
      x = canvas.width - pad;
      y = canvas.height - pad;
      ctx.textAlign = 'right';
    } else if (opts.position === 'bottom-left') {
      x = pad;
      y = canvas.height - pad;
      ctx.textAlign = 'left';
    } else if (opts.position === 'top-right') {
      x = canvas.width - pad;
      y = pad;
      ctx.textAlign = 'right';
    } else if (opts.position === 'top-left') {
      x = pad;
      y = pad;
      ctx.textAlign = 'left';
    }
    ctx.translate(x, y);
    ctx.rotate(rad);
    ctx.fillText(opts.text, 0, 0);
  }

  ctx.restore();
  return canvas;
}

export function enhanceSignatureCanvas(
  loaded: LoadedImage,
  opts: {
    threshold: number;
    contrast: number;
    mode: 'bw' | 'grayscale' | 'ink-blue' | 'original';
    autoTrim: boolean;
    targetWidth?: number;
    targetHeight?: number;
  }
): HTMLCanvasElement {
  const work = document.createElement('canvas');
  work.width = loaded.width;
  work.height = loaded.height;
  const ctx = work.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, work.width, work.height);
  ctx.drawImage(loaded.img, 0, 0);

  if (opts.mode !== 'original') {
    const imgData = ctx.getImageData(0, 0, work.width, work.height);
    const d = imgData.data;
    const factor = (259 * (opts.contrast + 255)) / (255 * (259 - opts.contrast));

    for (let i = 0; i < d.length; i += 4) {
      let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lum = Math.max(0, Math.min(255, factor * (lum - 128) + 128));

      if (opts.mode === 'bw') {
        const v = lum < opts.threshold ? Math.round(lum * 0.25) : 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      } else if (opts.mode === 'ink-blue') {
        if (lum < opts.threshold) {
          const strength = 1 - lum / Math.max(1, opts.threshold);
          d[i] = Math.round(255 * (1 - strength * 0.92));
          d[i + 1] = Math.round(255 * (1 - strength * 0.8));
          d[i + 2] = Math.round(255 * (1 - strength * 0.35));
        } else {
          d[i] = 255;
          d[i + 1] = 255;
          d[i + 2] = 255;
        }
      } else {
        const boosted = lum > opts.threshold + 25 ? 255 : Math.round(lum);
        d[i] = boosted;
        d[i + 1] = boosted;
        d[i + 2] = boosted;
      }
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  let sx = 0;
  let sy = 0;
  let sw = work.width;
  let sh = work.height;

  if (opts.autoTrim) {
    const imgData = ctx.getImageData(0, 0, work.width, work.height);
    const d = imgData.data;
    let minX = work.width;
    let minY = work.height;
    let maxX = 0;
    let maxY = 0;
    let found = false;
    for (let y = 0; y < work.height; y++) {
      for (let x = 0; x < work.width; x++) {
        const i = (y * work.width + x) * 4;
        if (d[i] < 242 || d[i + 1] < 242 || d[i + 2] < 242) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }
    if (found) {
      const padX = Math.max(8, Math.round((maxX - minX) * 0.06));
      const padY = Math.max(8, Math.round((maxY - minY) * 0.1));
      sx = Math.max(0, minX - padX);
      sy = Math.max(0, minY - padY);
      sw = Math.min(work.width - sx, maxX - minX + padX * 2);
      sh = Math.min(work.height - sy, maxY - minY + padY * 2);
    }
  }

  if (opts.targetWidth && opts.targetHeight) {
    const out = document.createElement('canvas');
    out.width = opts.targetWidth;
    out.height = opts.targetHeight;
    const octx = out.getContext('2d')!;
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, out.width, out.height);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    const scale = Math.min((out.width * 0.94) / sw, (out.height * 0.9) / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    octx.drawImage(work, sx, sy, sw, sh, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
    return out;
  }

  const trimmed = document.createElement('canvas');
  trimmed.width = sw;
  trimmed.height = sh;
  trimmed.getContext('2d')!.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);
  return trimmed;
}

export function applyBlurOrPixelate(
  loaded: LoadedImage,
  opts: {
    mode: 'blur' | 'pixelate';
    strength: number;
    regionOnly: boolean;
    region: { x: number; y: number; w: number; h: number }; // normalized 0..1
  }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = loaded.width;
  canvas.height = loaded.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(loaded.img, 0, 0);

  const rx = opts.regionOnly ? Math.round(opts.region.x * loaded.width) : 0;
  const ry = opts.regionOnly ? Math.round(opts.region.y * loaded.height) : 0;
  const rw = opts.regionOnly ? Math.max(4, Math.round(opts.region.w * loaded.width)) : loaded.width;
  const rh = opts.regionOnly ? Math.max(4, Math.round(opts.region.h * loaded.height)) : loaded.height;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (opts.mode === 'blur') {
    ctx.filter = `blur(${Math.max(1, opts.strength)}px)`;
    ctx.drawImage(loaded.img, 0, 0);
  } else {
    const pixelSize = Math.max(4, Math.round(opts.strength * 1.6));
    const smallW = Math.max(1, Math.floor(rw / pixelSize));
    const smallH = Math.max(1, Math.floor(rh / pixelSize));
    const tmp = document.createElement('canvas');
    tmp.width = smallW;
    tmp.height = smallH;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(loaded.img, rx, ry, rw, rh, 0, 0, smallW, smallH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
  }

  ctx.restore();
  return canvas;
}

export function composePassportPhotoSheet(
  loaded: LoadedImage,
  opts: {
    sheetPreset: '4x6' | 'a4';
    dpi: number;
    photoWidthMm: number;
    photoHeightMm: number;
    copies: number;
    gapMm: number;
    showCutLines: boolean;
    sheetBg?: string;
  }
): { canvas: HTMLCanvasElement; maxCapacity: number; renderedCopies: number } {
  const mmToPx = (mm: number) => Math.round((mm / 25.4) * opts.dpi);
  const sheetW = opts.sheetPreset === '4x6' ? mmToPx(152.4) : mmToPx(210);
  const sheetH = opts.sheetPreset === '4x6' ? mmToPx(101.6) : mmToPx(297);

  const photoW = Math.max(20, mmToPx(opts.photoWidthMm));
  const photoH = Math.max(20, mmToPx(opts.photoHeightMm));
  const gap = Math.max(4, mmToPx(opts.gapMm));
  const margin = mmToPx(6);

  const cols = Math.max(1, Math.floor((sheetW - margin * 2 + gap) / (photoW + gap)));
  const rows = Math.max(1, Math.floor((sheetH - margin * 2 + gap) / (photoH + gap)));
  const maxCapacity = cols * rows;
  const renderedCopies = Math.min(Math.max(1, opts.copies), maxCapacity);

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = opts.sheetBg || '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const gridCols = Math.min(cols, renderedCopies);
  const gridRows = Math.ceil(renderedCopies / cols);
  const totalW = gridCols * photoW + (gridCols - 1) * gap;
  const totalH = gridRows * photoH + (gridRows - 1) * gap;
  const startX = Math.round((sheetW - totalW) / 2);
  const startY = Math.round((sheetH - totalH) / 2);

  for (let i = 0; i < renderedCopies; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (photoW + gap);
    const y = startY + row * (photoH + gap);

    // Cover crop so image fills exact passport rectangle without distortion
    const srcRatio = loaded.width / loaded.height;
    const dstRatio = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = loaded.width;
    let sh = loaded.height;
    if (srcRatio > dstRatio) {
      sw = loaded.height * dstRatio;
      sx = (loaded.width - sw) / 2;
    } else {
      sh = loaded.width / dstRatio;
      sy = (loaded.height - sh) / 2;
    }

    ctx.drawImage(loaded.img, sx, sy, sw, sh, x, y, photoW, photoH);

    if (opts.showCutLines) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = Math.max(1, Math.round(opts.dpi / 150));
      ctx.strokeRect(x, y, photoW, photoH);
    }
  }

  return { canvas, maxCapacity, renderedCopies };
}

export interface DetectedSignature {
  detectedFormat: string;
  detectedMime: string;
  extensionHint: string;
  hexPreview: string;
  asciiPreview: string;
  matchesExtension: boolean;
}

export async function detectFileSignature(file: File): Promise<DetectedSignature> {
  const slice = file.slice(0, 32);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const hexArr = Array.from(bytes.slice(0, 16)).map((b) => b.toString(16).padStart(2, '0').toUpperCase());
  const hex = hexArr.join(' ');
  const ascii = Array.from(bytes.slice(0, 16))
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');

  let detectedFormat = 'Unknown / Plain Data';
  let detectedMime = file.type || 'application/octet-stream';
  let extensionHint = 'bin';

  const startsWith = (sig: number[]) => sig.every((v, idx) => bytes[idx] === v);

  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) {
    detectedFormat = 'PDF Document';
    detectedMime = 'application/pdf';
    extensionHint = 'pdf';
  } else if (startsWith([0xff, 0xd8, 0xff])) {
    detectedFormat = 'JPEG Image';
    detectedMime = 'image/jpeg';
    extensionHint = 'jpg';
  } else if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    detectedFormat = 'PNG Image';
    detectedMime = 'image/png';
    extensionHint = 'png';
  } else if (startsWith([0x47, 0x49, 0x46, 0x38])) {
    detectedFormat = 'GIF Image';
    detectedMime = 'image/gif';
    extensionHint = 'gif';
  } else if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    detectedFormat = 'WebP Image';
    detectedMime = 'image/webp';
    extensionHint = 'webp';
  } else if (startsWith([0x42, 0x4d])) {
    detectedFormat = 'BMP Bitmap Image';
    detectedMime = 'image/bmp';
    extensionHint = 'bmp';
  } else if (startsWith([0x50, 0x4b, 0x03, 0x04])) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'docx') {
      detectedFormat = 'ZIP-based Office Document (DOCX)';
      detectedMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      extensionHint = 'docx';
    } else if (ext === 'xlsx') {
      detectedFormat = 'ZIP-based Spreadsheet (XLSX)';
      detectedMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      extensionHint = 'xlsx';
    } else if (ext === 'pptx') {
      detectedFormat = 'ZIP-based Presentation (PPTX)';
      detectedMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      extensionHint = 'pptx';
    } else {
      detectedFormat = 'ZIP Archive';
      detectedMime = 'application/zip';
      extensionHint = 'zip';
    }
  } else if (startsWith([0x49, 0x44, 0x33]) || startsWith([0xff, 0xfb])) {
    detectedFormat = 'MP3 Audio';
    detectedMime = 'audio/mpeg';
    extensionHint = 'mp3';
  } else if (startsWith([0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 && bytes[9] === 0x41) {
    detectedFormat = 'WAV Audio';
    detectedMime = 'audio/wav';
    extensionHint = 'wav';
  } else if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    detectedFormat = 'MP4 / ISO Media Container';
    detectedMime = 'video/mp4';
    extensionHint = 'mp4';
  } else if (startsWith([0x7b]) || startsWith([0x5b])) {
    detectedFormat = 'Possible JSON Text';
    detectedMime = 'application/json';
    extensionHint = 'json';
  } else if (bytes.every((b) => b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b <= 0x7e) || b >= 0xc0)) {
    detectedFormat = 'UTF-8 / Plain Text';
    detectedMime = 'text/plain';
    extensionHint = 'txt';
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const matchesExtension =
    extensionHint === 'bin' ||
    ext === extensionHint ||
    (extensionHint === 'jpg' && (ext === 'jpeg' || ext === 'jpe')) ||
    (extensionHint === 'txt' && ['txt', 'md', 'csv', 'json', 'xml', 'html', 'log'].includes(ext));

  return {
    detectedFormat,
    detectedMime,
    extensionHint,
    hexPreview: hex,
    asciiPreview: ascii,
    matchesExtension,
  };
}
