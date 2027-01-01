import { Copy, Download, Plus, Printer, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob, downloadText, formatKB, sanitizeBaseName } from '../../lib/format';
import { compressToExactSize, loadImageFile, type LoadedImage } from '../../lib/imageEngine';
import { imagesToPdf, textToPdf } from '../../lib/pdfEngine';
import { FileDropzone } from '../tool/FileDropzone';

// 1. PHOTO & SIGNATURE COMBINED SHEET (EXACT DIMENSIONS + MAX KB)
export function PhotoSignatureCombinedTool() {
  const [photo, setPhoto] = useState<LoadedImage | null>(null);
  const [sig, setSig] = useState<LoadedImage | null>(null);
  const [layout, setLayout] = useState<'vertical' | 'horizontal'>('vertical');
  const [maxKb, setMaxKb] = useState(50);
  const [outW, setOutW] = useState(400);
  const [outH, setOutH] = useState(600);

  const photoRef = useRef(photo);
  const sigRef = useRef(sig);
  photoRef.current = photo;
  sigRef.current = sig;
  useEffect(() => () => {
    if (photoRef.current) URL.revokeObjectURL(photoRef.current.objectUrl);
    if (sigRef.current) URL.revokeObjectURL(sigRef.current.objectUrl);
  }, []);

  const handleExport = async () => {
    if (!photo || !sig) return;
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);

    const drawFit = (img: LoadedImage, x: number, y: number, w: number, h: number) => {
      const s = Math.min(w / img.width, h / img.height);
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img.img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    };

    if (layout === 'vertical') {
      const ph = Math.round(outH * 0.72);
      drawFit(photo, 12, 12, outW - 24, ph - 18);
      drawFit(sig, 12, ph + 6, outW - 24, outH - ph - 18);
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath(); ctx.moveTo(12, ph); ctx.lineTo(outW - 12, ph); ctx.stroke();
    } else {
      const pw = Math.round(outW * 0.45);
      drawFit(photo, 12, 12, pw - 18, outH - 24);
      drawFit(sig, pw + 6, 12, outW - pw - 18, outH - 24);
    }

    const res = await compressToExactSize(photo, {
      targetMaxBytes: maxKb * 1024,
      mime: 'image/jpeg',
      customCanvas: c,
      backgroundColor: '#FFFFFF',
      allowDownscale: false,
    });
    downloadBlob(res.blob, `photo-signature-combined-${formatKB(res.blob.size).replace(/\s+/g, '')}.jpg`);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FileDropzone compact accept="image/*" title={photo ? `Photo: ${photo.file.name}` : 'Upload Photograph'} onFiles={async (fs) => setPhoto(await loadImageFile(fs[0]))} />
        <FileDropzone compact accept="image/*" title={sig ? `Signature: ${sig.file.name}` : 'Upload Signature'} onFiles={async (fs) => setSig(await loadImageFile(fs[0]))} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className="block text-xs mb-1">Layout</label><select value={layout} onChange={(e) => setLayout(e.target.value as 'vertical' | 'horizontal')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"><option value="vertical">Photo Top / Sign Bottom</option><option value="horizontal">Side by Side</option></select></div>
        <div><label className="block text-xs mb-1">Width (px)</label><input type="number" value={outW} onChange={(e) => setOutW(Math.max(120, Number(e.target.value) || 400))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs mb-1">Height (px)</label><input type="number" value={outH} onChange={(e) => setOutH(Math.max(120, Number(e.target.value) || 600))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs mb-1">Max KB</label><input type="number" value={maxKb} onChange={(e) => setMaxKb(Math.max(10, Number(e.target.value) || 50))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
      </div>
      <button type="button" onClick={handleExport} disabled={!photo || !sig} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"><Download className="w-4 h-4" /> Combine & Download JPG</button>
    </div>
  );
}

// 2. MULTI-PAGE DOCUMENT SCANNER & SCAN TO PDF
export function DocumentScannerTool() {
  const [pages, setPages] = useState<Array<{ id: string; file: File; filter: 'original' | 'magic' | 'gray' | 'bw'; rotate: number; url: string }>>([]);
  const [busy, setBusy] = useState(false);

  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  useEffect(() => () => {
    pagesRef.current.forEach((pg) => URL.revokeObjectURL(pg.url));
  }, []);

  const add = (files: File[]) => {
    const added = files.map((file, i) => ({ id: `${Date.now()}-${i}`, file, filter: 'magic' as const, rotate: 0, url: URL.createObjectURL(file) }));
    setPages((p) => [...p, ...added]);
  };

  const handleExportPdf = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      const processed: File[] = [];
      for (const pg of pages) {
        const loaded = await loadImageFile(pg.file);
        const rad = (pg.rotate * Math.PI) / 180;
        const swap = pg.rotate % 180 !== 0;
        const c = document.createElement('canvas');
        c.width = swap ? loaded.height : loaded.width;
        c.height = swap ? loaded.width : loaded.height;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.translate(c.width / 2, c.height / 2);
        ctx.rotate(rad);
        if (pg.filter === 'magic') ctx.filter = 'contrast(135%) brightness(112%) saturate(110%)';
        if (pg.filter === 'gray') ctx.filter = 'grayscale(100%) contrast(135%) brightness(108%)';
        if (pg.filter === 'bw') ctx.filter = 'grayscale(100%) contrast(230%) brightness(118%)';
        ctx.drawImage(loaded.img, -loaded.width / 2, -loaded.height / 2);
        const blob = await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Fail'))), 'image/jpeg', 0.88));
        processed.push(new File([blob], pg.file.name, { type: 'image/jpeg' }));
        URL.revokeObjectURL(loaded.objectUrl);
      }
      const bytes = await imagesToPdf(processed, { pageSize: 'a4', orientation: 'portrait', marginPt: 16 });
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), 'filesaathi-scanned.pdf');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <FileDropzone compact accept="image/*" multiple title="Add document photos to scan & enhance" formatsLabel="Enhance contrast, rotate pages, and export as a single PDF" onFiles={add} />
      {pages.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pages.map((p, idx) => (
              <div key={p.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="h-48 bg-slate-100 dark:bg-slate-950 rounded flex items-center justify-center overflow-hidden">
                  <img
                    src={p.url}
                    alt={`Scan ${idx + 1}`}
                    style={{
                      transform: `rotate(${p.rotate}deg)`,
                      filter: p.filter === 'magic' ? 'contrast(1.35) brightness(1.12)' : p.filter === 'gray' ? 'grayscale(1) contrast(1.35)' : p.filter === 'bw' ? 'grayscale(1) contrast(2.3)' : 'none',
                    }}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <select value={p.filter} onChange={(e) => setPages((prev) => prev.map((x) => x.id === p.id ? { ...x, filter: e.target.value as typeof p.filter } : x))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                    <option value="magic">Enhanced Color</option>
                    <option value="bw">Crisp B&W</option>
                    <option value="gray">Grayscale</option>
                    <option value="original">Original</option>
                  </select>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setPages((prev) => prev.map((x) => x.id === p.id ? { ...x, rotate: (x.rotate + 90) % 360 } : x))} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer" title="Rotate"><RotateCw className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => { URL.revokeObjectURL(p.url); setPages((prev) => prev.filter((x) => x.id !== p.id)); }} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 text-red-600 cursor-pointer" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button type="button" onClick={handleExportPdf} disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> {busy ? 'Building PDF…' : `Export ${pages.length}-Page Scanned PDF`}
          </button>
        </>
      )}
    </div>
  );
}

// 3. BATCH APPLICATION FILE RENAMER -> ZIP
export function BatchFileRenamerTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [prefix, setPrefix] = useState('applicant_');
  const [startNum, setStartNum] = useState(1);

  const renamed = useMemo(() =>
    files.map((f, i) => {
      const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.')) : '';
      return { file: f, nextName: `${prefix}${String(startNum + i).padStart(2, '0')}${ext.toLowerCase()}` };
    }), [files, prefix, startNum]);

  const downloadZip = async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    for (const r of renamed) zip.file(r.nextName, r.file);
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'renamed-files.zip');
  };

  return (
    <div className="space-y-4">
      <FileDropzone compact multiple accept="*" title="Drop files to rename consistently and package as ZIP" onFiles={(fs) => setFiles((p) => [...p, ...fs])} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
        <div><label className="block text-xs mb-1">Filename Prefix</label><input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs mb-1">Start Number</label><input type="number" min={1} value={startNum} onChange={(e) => setStartNum(Math.max(1, Number(e.target.value) || 1))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
      </div>
      {renamed.length > 0 && (
        <>
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 text-xs font-mono">
            {renamed.map((r, i) => (
              <div key={i} className="px-3 py-2 flex justify-between gap-4">
                <span className="text-slate-500 truncate">{r.file.name}</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">→ {r.nextName}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={downloadZip} className="h-10 px-5 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download Renamed ZIP</button>
            <button type="button" onClick={() => setFiles([])} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">Clear</button>
          </div>
        </>
      )}
    </div>
  );
}

// 4. ASSIGNMENT & PROJECT COVER PAGE GENERATOR
export function CoverPageGeneratorTool() {
  const [institution, setInstitution] = useState('National Institute of Technology');
  const [department, setDepartment] = useState('Department of Computer Science');
  const [title, setTitle] = useState('Software Engineering Assignment — Unit II');
  const [subject, setSubject] = useState('CS-302: Database Management Systems');
  const [student, setStudent] = useState('Aarav Sharma');
  const [rollNo, setRollNo] = useState('2024CS104');
  const [guide, setGuide] = useState('Prof. R. Verma');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const exportPdf = async () => {
    const body = [
      institution.toUpperCase(),
      department,
      '',
      '',
      subject,
      '',
      'TITLE:',
      title,
      '',
      '',
      'Submitted By:',
      `${student} (Roll No: ${rollNo})`,
      '',
      'Submitted To:',
      guide,
      '',
      `Date: ${date}`,
    ].join('\n');
    const bytes = await textToPdf(body, { title: '', pageSize: 'a4', fontSize: 13, marginPt: 64 });
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `${sanitizeBaseName(title)}-cover.pdf`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-6 space-y-3">
        {[
          ['Institution / University', institution, setInstitution],
          ['Department', department, setDepartment],
          ['Subject / Course Code', subject, setSubject],
          ['Assignment / Project Title', title, setTitle],
          ['Student Name', student, setStudent],
          ['Roll / Registration Number', rollNo, setRollNo],
          ['Faculty / Guide Name', guide, setGuide],
        ].map(([label, val, setter]) => (
          <div key={String(label)}>
            <label className="block text-xs font-medium mb-1">{String(label)}</label>
            <input type="text" value={String(val)} onChange={(e) => (setter as (v: string) => void)(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
          </div>
        ))}
        <div><label className="block text-xs font-medium mb-1">Submission Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div className="flex flex-wrap gap-2 pt-2 no-print">
          <button type="button" onClick={() => window.print()} className="h-10 px-4 rounded-lg bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Printer className="w-4 h-4" /> Print Cover</button>
          <button type="button" onClick={exportPdf} className="h-10 px-4 rounded-lg bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download PDF</button>
        </div>
      </div>

      <div className="lg:col-span-6 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white text-slate-900 p-8 sm:p-10 flex flex-col justify-between text-center min-h-[460px] shadow-sm">
        <div className="space-y-1">
          <div className="font-display text-xl font-bold uppercase tracking-wide">{institution}</div>
          <div className="text-sm text-slate-600">{department}</div>
        </div>
        <div className="space-y-3 py-8 border-y border-slate-200">
          <div className="text-xs font-mono text-slate-500 uppercase">{subject}</div>
          <div className="font-display text-2xl font-bold leading-snug">{title}</div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-left text-xs sm:text-sm">
          <div>
            <div className="text-slate-400 text-xs">Submitted By</div>
            <div className="font-semibold">{student}</div>
            <div className="font-mono text-xs text-slate-600">{rollNo}</div>
          </div>
          <div className="text-right">
            <div className="text-slate-400 text-xs">Submitted To</div>
            <div className="font-semibold">{guide}</div>
            <div className="font-mono text-xs text-slate-600">{date}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 5. STUDY & EXAM TIMETABLE GENERATOR
export function TimetableGeneratorTool() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const [slots, setSlots] = useState([
    { time: '09:00 – 10:30', cells: ['Math', 'Physics', 'Math', 'English', 'Physics', 'Revision'] },
    { time: '11:00 – 12:30', cells: ['CS', 'Chemistry', 'CS', 'Chemistry', 'CS', 'Mock Test'] },
    { time: '15:00 – 16:30', cells: ['Notes', 'Practice', 'Notes', 'Practice', 'Reading', 'Free'] },
  ]);

  const toCsv = () => ['Time,' + days.join(','), ...slots.map((s) => [s.time, ...s.cells].map((c) => `"${c.replace(/"/g, '""')}"`).join(','))].join('\n');

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
        <table className="w-full text-xs sm:text-sm border-collapse">
          <thead className="bg-slate-50 dark:bg-slate-900">
            <tr>
              <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-800 w-36">Time Slot</th>
              {days.map((d) => <th key={d} className="p-2.5 text-left border-b border-slate-200 dark:border-slate-800 min-w-[110px]">{d}</th>)}
              <th className="w-10 border-b border-slate-200 dark:border-slate-800 no-print" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {slots.map((row, ri) => (
              <tr key={ri}>
                <td className="p-1.5"><input value={row.time} onChange={(e) => setSlots((p) => p.map((x, i) => i === ri ? { ...x, time: e.target.value } : x))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" /></td>
                {row.cells.map((cell, ci) => (
                  <td key={ci} className="p-1.5">
                    <input value={cell} onChange={(e) => setSlots((p) => p.map((x, i) => i === ri ? { ...x, cells: x.cells.map((c, j) => j === ci ? e.target.value : c) } : x))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
                  </td>
                ))}
                <td className="p-1.5 text-center no-print"><button type="button" onClick={() => setSlots((p) => p.filter((_, i) => i !== ri))} className="text-slate-400 hover:text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2 no-print">
        <button type="button" onClick={() => setSlots((p) => [...p, { time: '17:00 – 18:30', cells: days.map(() => '') }])} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add Row</button>
        <button type="button" onClick={() => downloadText(toCsv(), 'study-timetable.csv', 'text/csv')} className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Export CSV</button>
        <button type="button" onClick={() => window.print()} className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Printer className="w-3.5 h-3.5" /> Print Sheet</button>
      </div>
    </div>
  );
}

// 6. FLASHCARD & QUIZ GENERATOR
export function FlashcardQuizTool() {
  const [raw, setRaw] = useState('HTTP: Hypertext Transfer Protocol\nCPU: Central Processing Unit\nRAM: Random Access Memory\nSQL: Structured Query Language');
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const cards = useMemo(() =>
    raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
      const sep = line.indexOf(':');
      return sep > 0 ? { q: line.slice(0, sep).trim(), a: line.slice(sep + 1).trim() } : { q: line, a: '—' };
    }), [raw]);

  const current = cards[idx % Math.max(1, cards.length)];

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
      <div className="md:col-span-5 space-y-2">
        <label className="block text-xs font-medium">Enter one card per line (<span className="font-mono">Term: Definition</span>)</label>
        <textarea value={raw} onChange={(e) => { setRaw(e.target.value); setIdx(0); setFlipped(false); }} rows={10} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <button type="button" onClick={() => downloadText(cards.map((c) => `"${c.q}","${c.a}"`).join('\n'), 'flashcards.csv', 'text/csv')} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Download className="w-3.5 h-3.5" /> Export CSV</button>
      </div>

      <div className="md:col-span-7 space-y-4">
        {current && (
          <>
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="w-full min-h-[240px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors hover:border-blue-500"
            >
              <span className="text-xs font-mono text-slate-400 mb-2">{flipped ? 'ANSWER (click to flip)' : 'QUESTION (click to reveal)'}</span>
              <span className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{flipped ? current.a : current.q}</span>
            </button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => { setIdx((i) => (i - 1 + cards.length) % cards.length); setFlipped(false); }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Previous</button>
              <span className="font-mono text-xs text-slate-500">{(idx % cards.length) + 1} / {cards.length}</span>
              <button type="button" onClick={() => { setIdx((i) => (i + 1) % cards.length); setFlipped(false); }} className="h-9 px-4 rounded-lg bg-blue-700 text-white cursor-pointer">Next</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// 7. CITATION GENERATOR (APA, MLA, IEEE, HARVARD)
export function CitationGeneratorTool() {
  const [style, setStyle] = useState<'apa' | 'mla' | 'ieee' | 'harvard'>('apa');
  const [author, setAuthor] = useState('Sharma, A.');
  const [title, setTitle] = useState('Introduction to Modern Computing');
  const [source, setSource] = useState('Academic Press');
  const [year, setYear] = useState('2025');
  const [url, setUrl] = useState('');

  const citation = useMemo(() => {
    const u = url.trim() ? ` ${url.trim()}` : '';
    if (style === 'apa') return `${author} (${year}). ${title}. ${source}.${u}`;
    if (style === 'mla') return `${author} "${title}." ${source}, ${year}.${u}`;
    if (style === 'ieee') return `[1] ${author}, "${title}," ${source}, ${year}.${u}`;
    return `${author} (${year}) '${title}', ${source}.${u}`;
  }, [style, author, title, source, year, url]);

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-wrap gap-1.5">
        {(['apa', 'mla', 'ieee', 'harvard'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStyle(s)} className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium uppercase cursor-pointer ${style === s ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>{s}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="block text-xs mb-1">Author(s)</label><input value={author} onChange={(e) => setAuthor(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs mb-1">Year</label><input value={year} onChange={(e) => setYear(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div className="sm:col-span-2"><label className="block text-xs mb-1">Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs mb-1">Publisher / Journal</label><input value={source} onChange={(e) => setSource(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs mb-1">URL (optional)</label><input value={url} onChange={(e) => setUrl(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      </div>
      <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm leading-relaxed flex items-center justify-between gap-4">
        <span>{citation}</span>
        <button type="button" onClick={() => navigator.clipboard.writeText(citation)} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy</button>
      </div>
    </div>
  );
}

// 8. STATISTICS, FRACTION, RATIO & MATRIX CALCULATOR
export function MathStatsCalculatorTool() {
  const [numsInput, setNumsInput] = useState('12, 18, 15, 22, 15, 30, 28');
  const [tab, setTab] = useState<'stats' | 'ratio' | 'matrix'>('stats');
  const [rA, setRA] = useState('16');
  const [rB, setRB] = useState('9');
  const [m, setM] = useState([2, 3, 1, 4]);

  const stats = useMemo(() => {
    const arr = numsInput.split(/[\s,;]+/).map(Number).filter((x) => Number.isFinite(x));
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    const mean = arr.reduce((s, x) => s + x, 0) / arr.length;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const variance = arr.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / arr.length;
    const freq = new Map<number, number>();
    arr.forEach((x) => freq.set(x, (freq.get(x) || 0) + 1));
    let modeVal = arr[0]; let maxF = 0;
    freq.forEach((f, v) => { if (f > maxF) { maxF = f; modeVal = v; } });
    return { count: arr.length, sum: arr.reduce((s, x) => s + x, 0), mean, median, mode: maxF > 1 ? String(modeVal) : 'None', stdDev: Math.sqrt(variance), min: sorted[0], max: sorted[sorted.length - 1] };
  }, [numsInput]);

  const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
  const ga = Math.round(Number(rA) || 0);
  const gb = Math.round(Number(rB) || 0);
  const g = ga && gb ? gcd(ga, gb) : 1;
  const det = m[0] * m[3] - m[1] * m[2];

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        {(['stats', 'ratio', 'matrix'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${tab === t ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>{t}</button>
        ))}
      </div>

      {tab === 'stats' && (
        <div className="space-y-4">
          <textarea value={numsInput} onChange={(e) => setNumsInput(e.target.value)} rows={3} placeholder="Enter comma or space-separated numbers…" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              {[
                ['Mean', stats.mean.toFixed(3)],
                ['Median', stats.median.toFixed(3)],
                ['Mode', stats.mode],
                ['Std Dev (σ)', stats.stdDev.toFixed(3)],
                ['Count', stats.count],
                ['Sum', stats.sum.toFixed(2)],
                ['Min', stats.min],
                ['Max', stats.max],
              ].map(([k, v]) => (
                <div key={String(k)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  <div className="text-[11px] font-sans text-slate-500">{k}</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">{v}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ratio' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 max-w-xs">
            <div><label className="block text-xs mb-1">Value A</label><input type="number" value={rA} onChange={(e) => setRA(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" /></div>
            <div><label className="block text-xs mb-1">Value B</label><input type="number" value={rB} onChange={(e) => setRB(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" /></div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1 text-sm">
            <div>Simplified ratio: <strong>{ga / g} : {gb / g}</strong></div>
            <div>Fraction A/B: <strong>{gb !== 0 ? (ga / gb).toFixed(4) : 'Undefined'}</strong></div>
          </div>
        </div>
      )}

      {tab === 'matrix' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">2×2 Matrix Determinant & Transpose</p>
          <div className="grid grid-cols-2 gap-2.5 max-w-[220px]">
            {m.map((v, i) => (
              <input key={i} type="number" value={v} onChange={(e) => setM((p) => p.map((x, idx) => idx === i ? Number(e.target.value) || 0 : x))} className="h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-center" />
            ))}
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono space-y-1">
            <div>Determinant (ad − bc) = <strong>{det}</strong></div>
            <div>Transpose: [{m[0]}, {m[2]}] / [{m[1]}, {m[3]}]</div>
          </div>
        </div>
      )}
    </div>
  );
}

// 9. EXAM COUNTDOWN & RANDOM NUMBER GENERATOR
export function ExamCountdownTool() {
  const [name, setName] = useState('Final Semester Exam');
  const [date, setDate] = useState('2027-05-15');
  const daysLeft = Math.ceil((new Date(`${date}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000);

  return (
    <div className="space-y-5 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="block text-xs mb-1">Exam / Deadline Name</label><input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
        <div><label className="block text-xs mb-1">Target Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" /></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 text-center">
        <div className="text-xs text-slate-500">{name}</div>
        <div className="font-mono text-5xl font-bold text-blue-700 dark:text-blue-400 tabular-nums mt-2">{daysLeft}</div>
        <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">{daysLeft === 1 ? 'day remaining' : daysLeft >= 0 ? 'days remaining' : 'days since target date'}</div>
      </div>
    </div>
  );
}

export function RandomNumberTool() {
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(100);
  const [count, setCount] = useState(5);
  const [unique, setUnique] = useState(true);
  const [results, setResults] = useState<number[]>([]);

  const gen = () => {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const range = hi - lo + 1;
    const out: number[] = [];
    const seen = new Set<number>();
    const target = unique ? Math.min(count, range) : count;
    while (out.length < target) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      const n = lo + (buf[0] % range);
      if (unique && seen.has(n)) continue;
      seen.add(n);
      out.push(n);
    }
    setResults(out);
  };

  return (
    <div className="space-y-4 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><label className="block text-xs mb-1">Min</label><input type="number" value={min} onChange={(e) => setMin(Number(e.target.value) || 0)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs mb-1">Max</label><input type="number" value={max} onChange={(e) => setMax(Number(e.target.value) || 100)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
        <div><label className="block text-xs mb-1">Count</label><input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm" /></div>
      </div>
      <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={unique} onChange={(e) => setUnique(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Avoid duplicates</label>
      <button type="button" onClick={gen} className="h-10 px-5 rounded-lg bg-blue-700 text-white text-sm font-medium cursor-pointer">Generate Numbers</button>
      {results.length > 0 && (
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-lg font-semibold flex flex-wrap gap-3">
          {results.map((n, i) => <span key={i}>{n}</span>)}
        </div>
      )}
    </div>
  );
}
