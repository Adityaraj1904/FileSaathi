import { AlertCircle, CheckCircle2, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
import { detectFileSignature, type DetectedSignature } from '../../lib/imageEngine';
import { FileDropzone } from '../tool/FileDropzone';

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (c === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cell += c;
      }
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ',') {
        row.push(cell);
        cell = '';
      } else if (c === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (c === '\n' || c === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += c;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.length > 0));
}

// 1. JSON TO CSV
export function JsonToCsvTool() {
  const [input, setInput] = useState('[\n  { "name": "Aarav", "score": 92, "passed": true },\n  { "name": "Meera", "score": 88, "passed": true }\n]');
  const [csv, setCsv] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('data');

  const convert = (raw = input) => {
    setError(null);
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length === 0) throw new Error('JSON array is empty.');
      const keySet = new Set<string>();
      arr.forEach((item) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          Object.keys(item as Record<string, unknown>).forEach((k) => keySet.add(k));
        }
      });
      const cols = Array.from(keySet);
      if (cols.length === 0) throw new Error('JSON must contain an array of objects with key/value fields.');
      const dataRows = arr.map((item) => cols.map((k) => escapeCsvCell((item as Record<string, unknown>)?.[k])));
      const out = [cols.map(escapeCsvCell).join(','), ...dataRows.map((r) => r.join(','))].join('\n');
      setHeaders(cols);
      setPreviewRows(dataRows.slice(0, 12));
      setCsv(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON input.');
    }
  };

  return (
    <div className="space-y-5">
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={8} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs sm:text-sm" />
      <FileDropzone compact accept=".json,application/json" title="Or upload a .json file" onFiles={async (fs) => { const t = await fs[0].text(); setInput(t); setFileName(sanitizeBaseName(fs[0].name)); convert(t); }} />
      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => convert()} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">Convert to CSV</button>
        {csv && (
          <>
            <button type="button" onClick={() => downloadText(csv, `${fileName}.csv`, 'text/csv;charset=utf-8')} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download CSV</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(csv)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Copy className="w-4 h-4" /> Copy</button>
          </>
        )}
      </div>

      {headers.length > 0 && (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs font-mono">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>{headers.map((h) => <th key={h} className="px-3 py-2 text-left font-semibold border-b border-slate-200 dark:border-slate-800">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {previewRows.map((row, idx) => (
                <tr key={idx}>{row.map((cell, ci) => <td key={ci} className="px-3 py-2">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// 2. CSV TO JSON
export function CsvToJsonTool() {
  const [input, setInput] = useState('name,score,passed\nAarav,92,true\nMeera,88,true');
  const [hasHeader, setHasHeader] = useState(true);
  const [output, setOutput] = useState('');
  const [fileName, setFileName] = useState('data');
  const [error, setError] = useState<string | null>(null);

  const convert = (raw = input) => {
    setError(null);
    try {
      const rows = parseCsv(raw);
      if (rows.length === 0) throw new Error('No CSV rows found.');
      const data = hasHeader
        ? rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h.trim() || `col_${i + 1}`, r[i] ?? ''])))
        : rows;
      setOutput(JSON.stringify(data, null, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to parse CSV.');
    }
  };

  return (
    <div className="space-y-5">
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={7} className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs sm:text-sm" />
      <FileDropzone compact accept=".csv,text/csv" title="Or upload a .csv file" onFiles={async (fs) => { const t = await fs[0].text(); setInput(t); setFileName(sanitizeBaseName(fs[0].name)); convert(t); }} />
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="w-4 h-4 accent-blue-700" />
        First row contains column headers
      </label>
      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => convert()} className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">Convert to JSON</button>
        {output && (
          <>
            <button type="button" onClick={() => downloadText(output, `${fileName}.json`, 'application/json')} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Download className="w-4 h-4" /> Download JSON</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(output)} className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"><Copy className="w-4 h-4" /> Copy</button>
          </>
        )}
      </div>
      {output && (
        <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs overflow-x-auto max-h-80">{output}</pre>
      )}
    </div>
  );
}

// 3. FILE FORMAT DETECTOR (MAGIC BYTES)
export function FileFormatDetectorTool() {
  const [info, setInfo] = useState<{ file: File; sig: DetectedSignature } | null>(null);

  const onFile = async (files: File[]) => {
    const file = files[0];
    const sig = await detectFileSignature(file);
    setInfo({ file, sig });
  };

  return (
    <div className="space-y-6">
      <FileDropzone accept="*" title="Drop any file to inspect its true binary signature" formatsLabel="Reads first 32 bytes locally — never uploads the file" onFiles={onFile} />

      {info && (
        <div className="space-y-4">
          <div className={`p-3.5 rounded-lg border flex items-center gap-2.5 text-sm font-medium ${info.sig.matchesExtension ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'}`}>
            {info.sig.matchesExtension ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
            <span>
              {info.sig.matchesExtension
                ? 'File extension matches the detected binary header.'
                : `Warning: Filename extension does not match detected format (${info.sig.detectedFormat}).`}
            </span>
          </div>

          <table className="w-full text-sm border-collapse">
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {[
                ['File Name', info.file.name],
                ['Size', `${formatBytes(info.file.size)} (${info.file.size.toLocaleString()} bytes)`],
                ['Detected Format', info.sig.detectedFormat],
                ['Detected MIME Type', info.sig.detectedMime],
                ['Suggested Extension', `.${info.sig.extensionHint}`],
                ['Browser-Reported MIME', info.file.type || 'Not provided'],
                ['Header Hex (first 16 bytes)', info.sig.hexPreview],
                ['Header ASCII', info.sig.asciiPreview],
                ['Last Modified', new Date(info.file.lastModified).toLocaleString()],
              ].map(([k, v]) => (
                <tr key={k}>
                  <th className="py-2.5 pr-4 text-left font-medium text-slate-600 dark:text-slate-400 w-52">{k}</th>
                  <td className="py-2.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-white break-all">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
