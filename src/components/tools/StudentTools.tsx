import { Copy, Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { downloadBlob, downloadText } from '../../lib/format';

// 1. WORD & CHARACTER COUNTER
export function WordCounterTool() {
  const [text, setText] = useState('');

  const stats = useMemo(() => {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s/g, '').length;
    const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
    const readMin = Math.max(words.length > 0 ? 1 : 0, Math.ceil(words.length / 200));
    const speakMin = Math.max(words.length > 0 ? 1 : 0, Math.ceil(words.length / 130));

    const freq = new Map<string, number>();
    const stop = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'are', 'from', 'was', 'have', 'not', 'but', 'you', 'your', 'can', 'has', 'had', 'were', 'been']);
    for (const w of words) {
      const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (clean.length >= 3 && !stop.has(clean)) freq.set(clean, (freq.get(clean) || 0) + 1);
    }
    const topWords = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);

    return { words: words.length, chars, charsNoSpaces, sentences, paragraphs, readMin, speakMin, topWords };
  }, [text]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          ['Words', stats.words],
          ['Characters', stats.chars],
          ['No spaces', stats.charsNoSpaces],
          ['Sentences', stats.sentences],
          ['Paragraphs', stats.paragraphs],
          ['Read (min)', stats.readMin],
          ['Speak (min)', stats.speakMin],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">{val}</div>
            <div className="text-xs text-slate-500 mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        placeholder="Type or paste your essay, note, or assignment text here…"
        className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigator.clipboard.writeText(text)} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
          <button type="button" onClick={() => setText('')} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Clear</button>
        </div>

        {stats.topWords.length > 0 && (
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Frequent terms:</span>
            {stats.topWords.map(([w, c]) => (
              <span key={w} className="font-mono">{w} ({c})</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 2. CASE CONVERTER
export function CaseConverterTool() {
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  const transform = (fn: (s: string) => string) => setText((prev) => fn(prev));
  const words = (s: string) => s.match(/[A-Za-z0-9]+/g) || [];

  const buttons: Array<[string, (s: string) => string]> = [
    ['UPPERCASE', (s) => s.toUpperCase()],
    ['lowercase', (s) => s.toLowerCase()],
    ['Title Case', (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())],
    ['Sentence case', (s) => s.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase())],
    ['camelCase', (s) => words(s).map((w, i) => i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join('')],
    ['snake_case', (s) => words(s).map((w) => w.toLowerCase()).join('_')],
    ['kebab-case', (s) => words(s).map((w) => w.toLowerCase()).join('-')],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {buttons.map(([label, fn]) => (
          <button key={label} type="button" onClick={() => transform(fn)} className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 text-xs font-medium cursor-pointer">
            {label}
          </button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} placeholder="Enter or paste text to transform…" className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
          <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy Result'}
        </button>
        <button type="button" onClick={() => downloadText(text, 'converted-text.txt')} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
          <Download className="w-3.5 h-3.5" /> Download .txt
        </button>
        <button type="button" onClick={() => setText('')} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Clear</button>
      </div>
    </div>
  );
}

// 3. TEXT CLEANER, SORTER & COMPARE
export function TextUtilitiesTool() {
  const [tab, setTab] = useState<'clean' | 'compare'>('clean');
  const [text, setText] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');

  const lines = (s: string) => s.split(/\r?\n/);
  const diffRows = useMemo(() => {
    const la = lines(a);
    const lb = lines(b);
    const max = Math.max(la.length, lb.length);
    const out: Array<{ idx: number; left: string; right: string; same: boolean }> = [];
    for (let i = 0; i < max; i++) {
      const left = la[i] ?? '';
      const right = lb[i] ?? '';
      out.push({ idx: i + 1, left, right, same: left === right });
    }
    return out;
  }, [a, b]);

  return (
    <div className="space-y-5">
      <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button type="button" onClick={() => setTab('clean')} className={`px-4 py-1.5 rounded-md text-xs font-medium cursor-pointer ${tab === 'clean' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>Clean & Sort Lines</button>
        <button type="button" onClick={() => setTab('compare')} className={`px-4 py-1.5 rounded-md text-xs font-medium cursor-pointer ${tab === 'compare' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>Compare Two Texts</button>
      </div>

      {tab === 'clean' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setText((t) => t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim())} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Remove Extra Spaces</button>
            <button type="button" onClick={() => setText((t) => Array.from(new Set(lines(t).map((l) => l.trimEnd()))).join('\n'))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Remove Duplicate Lines</button>
            <button type="button" onClick={() => setText((t) => lines(t).filter((l) => l.trim()).join('\n'))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Remove Empty Lines</button>
            <button type="button" onClick={() => setText((t) => lines(t).sort((x, y) => x.localeCompare(y)).join('\n'))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Sort A → Z</button>
            <button type="button" onClick={() => setText((t) => lines(t).sort((x, y) => y.localeCompare(x)).join('\n'))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Sort Z → A</button>
            <button type="button" onClick={() => setText((t) => lines(t).sort((x, y) => x.length - y.length).join('\n'))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Sort by Length</button>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} placeholder="Paste lines or paragraphs here…" className="w-full p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigator.clipboard.writeText(text)} className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy</button>
            <button type="button" onClick={() => setText('')} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">Clear</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Original Text</label>
              <textarea value={a} onChange={(e) => setA(e.target.value)} rows={6} placeholder="Paste first text…" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Updated Text</label>
              <textarea value={b} onChange={(e) => setB(e.target.value)} rows={6} placeholder="Paste second text…" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            </div>
          </div>
          {(a || b) && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden text-xs font-mono">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                Line-by-line differences: {diffRows.filter((r) => !r.same).length} changed of {diffRows.length} lines
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {diffRows.map((r) => (
                  <div key={r.idx} className={`grid grid-cols-12 gap-2 px-3 py-1.5 ${r.same ? '' : 'bg-amber-50 dark:bg-amber-950/30'}`}>
                    <span className="col-span-1 text-slate-400 tabular-nums">{r.idx}</span>
                    <span className={`col-span-5 break-words ${r.same ? 'text-slate-600 dark:text-slate-400' : 'text-red-700 dark:text-red-300'}`}>{r.left || '∅'}</span>
                    <span className={`col-span-6 break-words ${r.same ? 'text-slate-600 dark:text-slate-400' : 'text-emerald-700 dark:text-emerald-300'}`}>{r.right || '∅'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 4. PERCENTAGE CALCULATOR
export function PercentageCalculatorTool() {
  const [obtained, setObtained] = useState('425');
  const [total, setTotal] = useState('500');
  const [pctVal, setPctVal] = useState('18');
  const [baseNum, setBaseNum] = useState('2500');
  const [fromNum, setFromNum] = useState('120');
  const [toNum, setToNum] = useState('150');

  const marksPct = Number(total) > 0 ? (Number(obtained) / Number(total)) * 100 : null;
  const xOfY = (Number(pctVal) / 100) * Number(baseNum);
  const pctChange = Number(fromNum) !== 0 ? ((Number(toNum) - Number(fromNum)) / Math.abs(Number(fromNum))) * 100 : null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Marks / Ratio Percentage</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Obtained</label>
            <input type="number" value={obtained} onChange={(e) => setObtained(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Total</label>
            <input type="number" value={total} onChange={(e) => setTotal(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{marksPct !== null ? `${marksPct.toFixed(2)}%` : '—'}</div>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">({obtained || 0} ÷ {total || 0}) × 100</p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">What is X% of Y?</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Percent (%)</label>
            <input type="number" value={pctVal} onChange={(e) => setPctVal(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Value (Y)</label>
            <input type="number" value={baseNum} onChange={(e) => setBaseNum(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{Number.isFinite(xOfY) ? xOfY.toFixed(2) : '—'}</div>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">({pctVal || 0} ÷ 100) × {baseNum || 0}</p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Percentage Change</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-slate-500 mb-1">From</label>
            <input type="number" value={fromNum} onChange={(e) => setFromNum(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">To</label>
            <input type="number" value={toNum} onChange={(e) => setToNum(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
            {pctChange !== null ? `${pctChange > 0 ? '+' : ''}${pctChange.toFixed(2)}%` : '—'}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">({toNum || 0} − {fromNum || 0}) ÷ |{fromNum || 0}| × 100</p>
        </div>
      </div>
    </div>
  );
}

// 5. CGPA & SGPA CALCULATOR
export function CgpaSgpaTool() {
  const [rows, setRows] = useState([
    { id: 1, name: 'Subject 1', credits: '4', grade: '9' },
    { id: 2, name: 'Subject 2', credits: '4', grade: '8' },
    { id: 3, name: 'Subject 3', credits: '3', grade: '9' },
    { id: 4, name: 'Subject 4', credits: '3', grade: '8.5' },
  ]);
  const [cgpaInput, setCgpaInput] = useState('8.4');
  const [multiplier, setMultiplier] = useState('9.5');

  const calc = useMemo(() => {
    let totalCred = 0;
    let totalPts = 0;
    for (const r of rows) {
      const c = Number(r.credits);
      const g = Number(r.grade);
      if (Number.isFinite(c) && c > 0 && Number.isFinite(g) && g >= 0) {
        totalCred += c;
        totalPts += c * g;
      }
    }
    return { totalCred, totalPts, sgpa: totalCred > 0 ? totalPts / totalCred : 0 };
  }, [rows]);

  const convertedPct = Number(cgpaInput) * Number(multiplier);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Credit-Weighted SGPA / GPA</h3>
          <button type="button" onClick={() => setRows((p) => [...p, { id: Date.now(), name: `Subject ${p.length + 1}`, credits: '3', grade: '8' }])} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Subject
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 pr-3">Course / Subject</th>
                <th className="py-2 pr-3 w-28">Credits</th>
                <th className="py-2 pr-3 w-32">Grade Point</th>
                <th className="py-2 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3">
                    <input type="text" value={r.name} onChange={(e) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
                  </td>
                  <td className="py-2 pr-3">
                    <input type="number" step="0.5" min="0" value={r.credits} onChange={(e) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, credits: e.target.value } : x))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
                  </td>
                  <td className="py-2 pr-3">
                    <input type="number" step="0.1" min="0" max="10" value={r.grade} onChange={(e) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, grade: e.target.value } : x))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums" />
                  </td>
                  <td className="py-2 text-right">
                    <button type="button" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} disabled={rows.length === 1} className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer" aria-label="Remove subject">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs text-slate-500">Calculated SGPA</span>
            <div className="font-mono text-3xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{calc.sgpa.toFixed(2)}</div>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums space-y-0.5 text-right">
            <div>Total Credits: {calc.totalCred}</div>
            <div>Weighted Points: {calc.totalPts.toFixed(2)}</div>
          </div>
        </div>
      </div>

      <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">CGPA to Percentage Converter</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Your CGPA</label>
            <input type="number" step="0.01" min="0" max="10" value={cgpaInput} onChange={(e) => setCgpaInput(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Conversion Multiplier</label>
            <input type="number" step="0.1" min="1" max="25" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
          </div>
          <div className="h-10 flex items-center gap-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            = {Number.isFinite(convertedPct) ? `${convertedPct.toFixed(2)}%` : '—'}
          </div>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Assumption: Uses the linear formula <span className="font-mono">Percentage = CGPA × {multiplier}</span>. CBSE and several Indian universities use 9.5×, while others use 10× or offset formulas such as (CGPA − 0.75) × 10. Always check your institution’s official conversion circular.
        </p>
      </div>
    </div>
  );
}

// 6. ATTENDANCE CALCULATOR
export function AttendanceCalculatorTool() {
  const [total, setTotal] = useState('40');
  const [attended, setAttended] = useState('28');
  const [target, setTarget] = useState('75');

  const T = Math.max(0, Math.floor(Number(total) || 0));
  const A = Math.max(0, Math.min(T, Math.floor(Number(attended) || 0)));
  const P = Math.min(99, Math.max(1, Number(target) || 75));
  const current = T > 0 ? (A / T) * 100 : 0;

  let message = '';
  if (T === 0) {
    message = 'Enter total classes conducted to calculate your attendance.';
  } else if (current < P) {
    const needed = Math.ceil(((P / 100) * T - A) / (1 - P / 100));
    message = `You need to attend the next ${Math.max(1, needed)} consecutive class${needed === 1 ? '' : 'es'} to reach ${P}%.`;
  } else {
    const canMiss = Math.floor(A / (P / 100) - T);
    message = canMiss > 0
      ? `You can miss up to ${canMiss} upcoming class${canMiss === 1 ? '' : 'es'} and still stay at or above ${P}%.`
      : `You are right on track. Attend the next class to maintain ${P}%.`;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="att-t" className="block text-xs font-medium mb-1">Total Classes Conducted</label>
          <input id="att-t" type="number" min={0} value={total} onChange={(e) => setTotal(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="att-a" className="block text-xs font-medium mb-1">Classes Attended</label>
          <input id="att-a" type="number" min={0} value={attended} onChange={(e) => setAttended(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
        </div>
        <div>
          <label htmlFor="att-p" className="block text-xs font-medium mb-1">Target Percentage (%)</label>
          <input id="att-p" type="number" min={1} max={99} value={target} onChange={(e) => setTarget(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 space-y-2">
        <div className="text-xs text-slate-500">Current Attendance</div>
        <div className={`font-mono text-4xl font-bold tabular-nums ${current >= P ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
          {current.toFixed(2)}%
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-300">{message}</p>
      </div>
    </div>
  );
}

// 7. QR CODE GENERATOR
export function QrCodeTool() {
  const [text, setText] = useState('https://filesaathi.example');
  const [size, setSize] = useState(512);
  const [fg, setFg] = useState('#0F172A');
  const [bg, setBg] = useState('#FFFFFF');
  const [level, setLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [pngUrl, setPngUrl] = useState('');
  const [svgStr, setSvgStr] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      if (!text.trim()) {
        setPngUrl('');
        setSvgStr('');
        return;
      }
      const QRCode = await import('qrcode');
      const dataUrl = await QRCode.toDataURL(text, {
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark: fg, light: bg },
      });
      const svg = await QRCode.toString(text, {
        type: 'svg',
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark: fg, light: bg },
      });
      if (active) {
        setPngUrl(dataUrl);
        setSvgStr(svg);
      }
    })();
    return () => { active = false; };
  }, [text, size, fg, bg, level]);

  const downloadPng = async () => {
    if (!pngUrl) return;
    const res = await fetch(pngUrl);
    downloadBlob(await res.blob(), 'filesaathi-qrcode.png');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      <div className="md:col-span-7 space-y-4">
        <div>
          <label htmlFor="qr-txt" className="block text-xs font-medium mb-1">URL, Text, Email, or Wi-Fi String</label>
          <textarea id="qr-txt" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="https://..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Size (px)</label>
            <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value={256}>256</option>
              <option value={512}>512</option>
              <option value={1024}>1024</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Correction</label>
            <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Foreground</label>
            <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="w-full h-9 rounded border border-slate-300 cursor-pointer" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Background</label>
            <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-full h-9 rounded border border-slate-300 cursor-pointer" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button type="button" onClick={downloadPng} disabled={!pngUrl} className="h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
            <Download className="w-4 h-4" /> Download PNG
          </button>
          <button type="button" onClick={() => svgStr && downloadText(svgStr, 'filesaathi-qrcode.svg', 'image/svg+xml')} disabled={!svgStr} className="h-10 px-5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
            <Download className="w-4 h-4" /> Download SVG
          </button>
        </div>
      </div>

      <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 flex items-center justify-center min-h-[260px]">
        {pngUrl ? (
          <img src={pngUrl} alt="Generated QR code" className="w-52 h-52 rounded shadow-sm bg-white" />
        ) : (
          <span className="text-xs text-slate-500">Enter text or a URL to generate your QR code.</span>
        )}
      </div>
    </div>
  );
}

// 8. DATE & AGE CALCULATOR
export function DateAgeCalculatorTool() {
  const today = new Date().toISOString().slice(0, 10);
  const [dob, setDob] = useState('2000-01-15');
  const [refDate, setRefDate] = useState(today);

  const diff = useMemo(() => {
    const start = new Date(`${dob}T00:00:00`);
    const end = new Date(`${refDate}T00:00:00`);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
    const inverted = end < start;
    const d1 = inverted ? end : start;
    const d2 = inverted ? start : end;

    let years = d2.getFullYear() - d1.getFullYear();
    let months = d2.getMonth() - d1.getMonth();
    let days = d2.getDate() - d1.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(d2.getFullYear(), d2.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.round((d2.getTime() - d1.getTime()) / 86_400_000);
    return { years, months, days, totalDays, weeks: (totalDays / 7).toFixed(1), inverted };
  }, [dob, refDate]);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="da-start" className="block text-xs font-medium mb-1">Start Date / Date of Birth</label>
          <input id="da-start" type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
        <div>
          <label htmlFor="da-end" className="block text-xs font-medium mb-1">Reference / Cutoff Date</label>
          <input id="da-end" type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>
      </div>

      {diff && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
            <div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{diff.years}</div>
            <div className="text-xs text-slate-500">Years</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{diff.months}</div>
            <div className="text-xs text-slate-500">Months</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{diff.days}</div>
            <div className="text-xs text-slate-500">Days</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{diff.totalDays.toLocaleString()}</div>
            <div className="text-xs text-slate-500">Total Days ({diff.weeks} wk)</div>
          </div>
        </div>
      )}
    </div>
  );
}

// 9. EMI, GST & DISCOUNT CALCULATOR
export function EmiGstCalculatorTool() {
  const [tab, setTab] = useState<'emi' | 'gst' | 'discount'>('emi');
  const [principal, setPrincipal] = useState('500000');
  const [rate, setRate] = useState('9.5');
  const [months, setMonths] = useState('60');
  const [gstAmount, setGstAmount] = useState('1000');
  const [gstRate, setGstRate] = useState('18');
  const [gstMode, setGstMode] = useState<'add' | 'remove'>('add');
  const [price, setPrice] = useState('2499');
  const [disc, setDisc] = useState('25');

  const emi = useMemo(() => {
    const P = Number(principal) || 0;
    const r = (Number(rate) || 0) / 1200;
    const n = Math.max(1, Number(months) || 1);
    const m = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const total = m * n;
    return { monthly: m, interest: total - P, total };
  }, [principal, rate, months]);

  const gst = useMemo(() => {
    const amt = Number(gstAmount) || 0;
    const g = Number(gstRate) || 0;
    if (gstMode === 'add') {
      const tax = (amt * g) / 100;
      return { base: amt, tax, final: amt + tax };
    }
    const base = amt / (1 + g / 100);
    return { base, tax: amt - base, final: amt };
  }, [gstAmount, gstRate, gstMode]);

  const sale = useMemo(() => {
    const p = Number(price) || 0;
    const d = Number(disc) || 0;
    const saved = (p * d) / 100;
    return { saved, payable: p - saved };
  }, [price, disc]);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        {(['emi', 'gst', 'discount'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-md text-xs font-medium uppercase cursor-pointer ${tab === t ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'emi' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs mb-1">Loan Amount</label><input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
            <div><label className="block text-xs mb-1">Annual Rate (%)</label><input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
            <div><label className="block text-xs mb-1">Tenure (Months)</label><input type="number" value={months} onChange={(e) => setMonths(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Monthly EMI</div><div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{emi.monthly.toFixed(2)}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Total Interest</div><div className="font-mono text-xl font-bold tabular-nums">{emi.interest.toFixed(2)}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Total Payable</div><div className="font-mono text-xl font-bold tabular-nums">{emi.total.toFixed(2)}</div></div>
          </div>
        </div>
      )}

      {tab === 'gst' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs mb-1">Amount</label><input type="number" value={gstAmount} onChange={(e) => setGstAmount(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
            <div><label className="block text-xs mb-1">GST Rate (%)</label><input type="number" value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
            <div>
              <label className="block text-xs mb-1">Mode</label>
              <select value={gstMode} onChange={(e) => setGstMode(e.target.value as 'add' | 'remove')} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="add">Add GST (Exclusive)</option>
                <option value="remove">Remove GST (Inclusive)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Net Amount</div><div className="font-mono text-xl font-bold tabular-nums">{gst.base.toFixed(2)}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">GST Tax</div><div className="font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">{gst.tax.toFixed(2)}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Total Amount</div><div className="font-mono text-xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{gst.final.toFixed(2)}</div></div>
          </div>
        </div>
      )}

      {tab === 'discount' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs mb-1">Original Price</label><input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
            <div><label className="block text-xs mb-1">Discount (%)</label><input type="number" value={disc} onChange={(e) => setDisc(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">You Save</div><div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{sale.saved.toFixed(2)}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"><div className="text-xs text-slate-500">Final Price</div><div className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">{sale.payable.toFixed(2)}</div></div>
          </div>
        </div>
      )}
    </div>
  );
}

// 10. PIXELS / CM / MM / INCH / DPI CONVERTER
export function PxCmDpiTool() {
  const [dpi, setDpi] = useState(300);
  const [px, setPx] = useState('413');
  const d = Math.max(1, dpi);
  const numPx = Number(px) || 0;
  const inches = numPx / d;
  const cm = inches * 2.54;
  const mm = inches * 25.4;

  const setFromCm = (val: string) => setPx(String(Math.round(((Number(val) || 0) / 2.54) * d)));
  const setFromMm = (val: string) => setPx(String(Math.round(((Number(val) || 0) / 25.4) * d)));
  const setFromIn = (val: string) => setPx(String(Math.round((Number(val) || 0) * d)));

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <label className="block text-xs font-medium mb-1">Resolution (DPI / PPI)</label>
        <div className="flex flex-wrap gap-2 items-center">
          <input type="number" min={1} max={1200} value={dpi} onChange={(e) => setDpi(Math.max(1, Number(e.target.value) || 300))} className="w-32 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" />
          {[96, 150, 200, 300].map((v) => (
            <button key={v} type="button" onClick={() => setDpi(v)} className={`h-9 px-3 rounded-md border text-xs font-mono cursor-pointer ${dpi === v ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}>{v} DPI</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div><label className="block text-xs font-medium mb-1">Pixels (px)</label><input type="number" value={px} onChange={(e) => setPx(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
        <div><label className="block text-xs font-medium mb-1">Centimetres (cm)</label><input type="number" step="0.01" value={cm.toFixed(2)} onChange={(e) => setFromCm(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
        <div><label className="block text-xs font-medium mb-1">Millimetres (mm)</label><input type="number" step="0.1" value={mm.toFixed(1)} onChange={(e) => setFromMm(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
        <div><label className="block text-xs font-medium mb-1">Inches (in)</label><input type="number" step="0.01" value={inches.toFixed(2)} onChange={(e) => setFromIn(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums" /></div>
      </div>

      <p className="text-xs text-slate-500">
        Common passport photo size: 3.5 × 4.5 cm = 413 × 531 px at 300 DPI (or 276 × 354 px at 200 DPI).
      </p>
    </div>
  );
}

// 11. SECURE PASSWORD GENERATOR
export function PasswordGeneratorTool() {
  const [len, setLen] = useState(16);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [nums, setNums] = useState(true);
  const [syms, setSyms] = useState(true);
  const [pw, setPw] = useState('');
  const [copied, setCopied] = useState(false);

  const generate = () => {
    let pool = '';
    if (upper) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    if (lower) pool += 'abcdefghijkmnopqrstuvwxyz';
    if (nums) pool += '23456789';
    if (syms) pool += '!@#$%^&*()-_=+[]{}';
    if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz';
    const arr = new Uint32Array(len);
    crypto.getRandomValues(arr);
    setPw(Array.from(arr, (n) => pool[n % pool.length]).join(''));
    setCopied(false);
  };

  useEffect(() => { generate(); }, []);

  return (
    <div className="space-y-5 max-w-xl">
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={pw} className="flex-1 min-w-[180px] h-12 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-base sm:text-lg tracking-wide" />
        <button type="button" onClick={generate} className="h-12 w-12 inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" aria-label="Regenerate">
          <RefreshCw className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => { navigator.clipboard.writeText(pw); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="h-12 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer whitespace-nowrap">
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div>
        <label className="flex justify-between text-sm font-medium mb-1"><span>Length</span><span className="font-mono tabular-nums">{len}</span></label>
        <input type="range" min={8} max={48} value={len} onChange={(e) => setLen(Number(e.target.value))} className="w-full accent-blue-700" />
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Uppercase (A–Z)</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Lowercase (a–z)</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={nums} onChange={(e) => setNums(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Numbers (0–9)</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={syms} onChange={(e) => setSyms(e.target.checked)} className="w-4 h-4 accent-blue-700" /> Symbols (!@#$…)</label>
      </div>
      <p className="text-xs text-slate-500">Generated locally using your browser’s cryptographically secure <span className="font-mono">crypto.getRandomValues</span> API. Never transmitted or stored.</p>
    </div>
  );
}

// 12. SCIENTIFIC CALCULATOR (safe recursive parser, zero eval)
function safeEvaluate(expr: string, deg: boolean): number {
  const tokens = expr
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, String(Math.PI))
    .replace(/e(?![0-9+-])/g, String(Math.E));

  let i = 0;
  const parseExpr = (): number => {
    let val = parseTerm();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parsePow();
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++];
      const right = parsePow();
      val = op === '*' ? val * right : val / right;
    }
    return val;
  };
  const parsePow = (): number => {
    let val = parseUnary();
    if (tokens[i] === '^') {
      i++;
      val = Math.pow(val, parsePow());
    }
    return val;
  };
  const parseUnary = (): number => {
    if (tokens[i] === '-') { i++; return -parseUnary(); }
    if (tokens[i] === '+') { i++; return parseUnary(); }
    return parseAtom();
  };
  const parseAtom = (): number => {
    if (tokens[i] === '(') {
      i++;
      const v = parseExpr();
      if (tokens[i] === ')') i++;
      return v;
    }
    const fnMatch = /^(sin|cos|tan|sqrt|ln|log)\(/.exec(tokens.slice(i));
    if (fnMatch) {
      const fn = fnMatch[1];
      i += fn.length + 1;
      const arg = parseExpr();
      if (tokens[i] === ')') i++;
      const rad = deg ? (arg * Math.PI) / 180 : arg;
      if (fn === 'sin') return Math.sin(rad);
      if (fn === 'cos') return Math.cos(rad);
      if (fn === 'tan') return Math.tan(rad);
      if (fn === 'sqrt') return Math.sqrt(arg);
      if (fn === 'ln') return Math.log(arg);
      return Math.log10(arg);
    }
    const numMatch = /^[0-9]*\.?[0-9]+/.exec(tokens.slice(i));
    if (!numMatch) throw new Error('Invalid syntax');
    i += numMatch[0].length;
    return Number(numMatch[0]);
  };
  const res = parseExpr();
  if (i !== tokens.length || !Number.isFinite(res)) throw new Error('Invalid expression');
  return res;
}

export function ScientificCalculatorTool() {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');
  const [deg, setDeg] = useState(true);

  const run = () => {
    if (!expr.trim()) return;
    try {
      const v = safeEvaluate(expr, deg);
      setResult(Number(v.toPrecision(12)).toString());
    } catch {
      setResult('Error');
    }
  };

  const keys = [
    'sin(', 'cos(', 'tan(', 'sqrt(', 'C',
    'ln(', 'log(', '(', ')', '⌫',
    '7', '8', '9', '÷', '^',
    '4', '5', '6', '×', 'π',
    '1', '2', '3', '-', 'e',
    '0', '.', '+', '=',
  ];

  return (
    <div className="max-w-md space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1">
        <div className="flex justify-between text-xs text-slate-500">
          <button type="button" onClick={() => setDeg((d) => !d)} className="font-mono font-semibold text-blue-700 dark:text-blue-400 cursor-pointer">
            {deg ? 'DEG' : 'RAD'}
          </button>
          <span className="truncate font-mono">{expr || '0'}</span>
        </div>
        <div className="font-mono text-3xl font-bold text-right text-slate-900 dark:text-white tabular-nums truncate">
          {result}
        </div>
      </div>

      <input
        type="text"
        value={expr}
        onChange={(e) => setExpr(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') run(); }}
        placeholder="Type expression e.g. sin(30) + sqrt(16)"
        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
      />

      <div className="grid grid-cols-5 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              if (k === 'C') { setExpr(''); setResult('0'); }
              else if (k === '⌫') setExpr((p) => p.slice(0, -1));
              else if (k === '=') run();
              else setExpr((p) => p + k);
            }}
            className={`h-11 rounded-lg font-mono text-sm font-medium cursor-pointer ${
              k === '='
                ? 'col-span-2 bg-blue-700 hover:bg-blue-800 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
