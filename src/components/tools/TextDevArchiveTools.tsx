import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileArchive,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { downloadBlob, downloadText, formatBytes, sanitizeBaseName } from '../../lib/format';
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

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!value}
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

// 1. TEXT ENCODING TOOL (Binary, Hex, Base64, URL, HTML Entities)
export function TextEncodingTool({
  defaultMode = 'base64',
}: {
  defaultMode?: 'binary' | 'hex' | 'base64' | 'url' | 'html-entity';
}) {
  const [mode, setMode] = useState<'binary' | 'hex' | 'base64' | 'url' | 'html-entity'>(defaultMode);
  const [direction, setDirection] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('');

  const { output, error } = useMemo(() => {
    if (!input) return { output: '', error: null as string | null };
    try {
      if (mode === 'base64') {
        return { output: direction === 'encode' ? utf8ToBase64(input) : base64ToUtf8(input), error: null };
      }
      if (mode === 'url') {
        return { output: direction === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input), error: null };
      }
      if (mode === 'html-entity') {
        if (direction === 'encode') {
          return {
            output: input
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&#39;'),
            error: null,
          };
        }
        const doc = new DOMParser().parseFromString(input, 'text/html');
        return { output: doc.documentElement.textContent || '', error: null };
      }
      if (mode === 'binary') {
        if (direction === 'encode') {
          const bytes = new TextEncoder().encode(input);
          return { output: Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' '), error: null };
        }
        const chunks = input.trim().split(/\s+/).filter(Boolean);
        const bytes = new Uint8Array(
          chunks.map((c) => {
            if (!/^[01]{1,8}$/.test(c)) throw new Error('Invalid binary byte.');
            return parseInt(c, 2);
          })
        );
        return { output: new TextDecoder('utf-8', { fatal: false }).decode(bytes), error: null };
      }
      // hex
      if (direction === 'encode') {
        const bytes = new TextEncoder().encode(input);
        return { output: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' '), error: null };
      }
      const cleanHex = input.replace(/[^0-9a-fA-F]/g, '');
      if (cleanHex.length % 2 !== 0) throw new Error('Hex input must have an even number of digits.');
      const bytes = new Uint8Array(cleanHex.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
      }
      return { output: new TextDecoder('utf-8', { fatal: false }).decode(bytes), error: null };
    } catch (e) {
      return { output: '', error: e instanceof Error ? e.message : 'Unable to convert input in the selected mode.' };
    }
  }, [input, mode, direction]);

  const modes: Array<{ id: typeof mode; label: string }> = [
    { id: 'base64', label: 'Base64' },
    { id: 'binary', label: 'Binary' },
    { id: 'hex', label: 'Hexadecimal' },
    { id: 'url', label: 'URL Encode' },
    { id: 'html-entity', label: 'HTML Entities' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`h-9 px-3.5 rounded-lg text-xs font-medium border cursor-pointer ${
              mode === m.id
                ? 'bg-blue-700 text-white border-blue-700'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {m.label}
          </button>
        ))}
        <div className="ml-auto inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setDirection('encode')}
            className={`h-9 px-3.5 text-xs font-medium cursor-pointer ${
              direction === 'encode' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Encode
          </button>
          <button
            type="button"
            onClick={() => setDirection('decode')}
            className={`h-9 px-3.5 text-xs font-medium cursor-pointer ${
              direction === 'decode' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Decode
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label htmlFor="enc-in" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Input ({direction === 'encode' ? 'Plain Text' : mode.toUpperCase()})
            </label>
            <button
              type="button"
              onClick={() => setInput('')}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <textarea
            id="enc-in"
            rows={8}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={direction === 'encode' ? 'Type or paste text to encode…' : `Paste ${mode} value to decode…`}
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs leading-relaxed"
          />
        </div>
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Output</span>
            <div className="flex items-center gap-1.5">
              <CopyButton value={output} />
              <button
                type="button"
                disabled={!output}
                onClick={() => downloadText(output, `filesaathi-${mode}-${direction}.txt`)}
                className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <textarea
            readOnly
            rows={8}
            value={output}
            placeholder="Converted output will appear here…"
            className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs leading-relaxed"
          />
        </div>
      </div>

      {error && <ErrBox msg={error} />}
    </div>
  );
}

// 2. MARKDOWN TO HTML LIVE PREVIEWER & EXPORTER
export function MarkdownConverterTool() {
  const [markdown, setMarkdown] = useState(
    `# FileSaathi Markdown Notes\n\nWrite **bold**, *italic*, or \`inline code\` directly in your browser.\n\n## Quick Checklist\n- Local conversion with zero uploads\n- Export standalone HTML or Markdown\n- Safe sandboxed live preview\n\n| Feature | Mode |\n| --- | --- |\n| Live Preview | Browser |\n| HTML Export | Instant |\n`
  );
  const [htmlBody, setHtmlBody] = useState('');
  const [view, setView] = useState<'preview' | 'source'>('preview');

  useEffect(() => {
    let active = true;
    import('marked').then(({ marked }) => {
      const rendered = marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;
      if (active) setHtmlBody(rendered);
    });
    return () => {
      active = false;
    };
  }, [markdown]);

  const fullHtmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Markdown Document</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #0f172a; max-width: 780px; margin: 24px auto; padding: 0 20px; }
  h1, h2, h3 { line-height: 1.25; margin-top: 1.3em; }
  code { background: #f1f5f9; padding: 2px 5px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 0.9em; }
  pre { background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; overflow-x: auto; }
  pre code { background: transparent; color: inherit; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
  th { background: #f8fafc; }
  blockquote { border-left: 3px solid #2563eb; margin: 1em 0; padding: 0.2em 1em; color: #475569; }
</style>
</head>
<body>${htmlBody}</body>
</html>`;

  const loadFile = async (files: File[]) => {
    const content = await files[0].text();
    setMarkdown(content);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setView('preview')}
            className={`h-9 px-3.5 text-xs font-medium cursor-pointer ${
              view === 'preview' ? 'bg-blue-700 text-white' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            Sandboxed Preview
          </button>
          <button
            type="button"
            onClick={() => setView('source')}
            className={`h-9 px-3.5 text-xs font-medium cursor-pointer ${
              view === 'source' ? 'bg-blue-700 text-white' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            HTML Source
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton value={htmlBody} label="Copy HTML" />
          <button
            type="button"
            onClick={() => downloadText(fullHtmlDoc, 'document.html', 'text/html;charset=utf-8')}
            className="h-8 px-3 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download .html
          </button>
          <button
            type="button"
            onClick={() => downloadText(markdown, 'document.md', 'text/markdown;charset=utf-8')}
            className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> .md
          </button>
        </div>
      </div>

      <FileDropzone
        compact
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        title="Optional: load a .md or .txt file"
        formatsLabel="Markdown (.md, .txt)"
        onFiles={loadFile}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label htmlFor="md-editor" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Markdown Editor
          </label>
          <textarea
            id="md-editor"
            rows={16}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs leading-relaxed"
          />
        </div>
        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {view === 'preview' ? 'Live Preview (Sandboxed)' : 'Generated HTML'}
          </span>
          {view === 'preview' ? (
            <iframe
              sandbox=""
              title="Markdown live preview"
              srcDoc={fullHtmlDoc}
              className="w-full h-[348px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white"
            />
          ) : (
            <textarea
              readOnly
              rows={16}
              value={htmlBody}
              className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs leading-relaxed"
            />
          )}
        </div>
      </div>
    </div>
  );
}

// 3. TEXT EXTRACTOR & GENERATOR (Lorem Ipsum, Slugs, Emails/URLs/Numbers, Duplicate Words)
const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'do', 'eiusmod',
  'tempor', 'incididunt', 'ut', 'labore', 'et', 'dolore', 'magna', 'aliqua', 'enim', 'ad', 'minim',
  'veniam', 'quis', 'nostrud', 'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex', 'ea',
  'commodo', 'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit', 'voluptate', 'velit', 'esse',
  'cillum', 'fugiat', 'nulla', 'pariatur', 'excepteur', 'sint', 'occaecat', 'cupidatat', 'non', 'proident',
  'sunt', 'culpa', 'qui', 'officia', 'deserunt', 'mollit', 'anim', 'id', 'est', 'laborum', 'vitae',
  'elementum', 'curabitur', 'pulvinar', 'sapien', 'faucibus', 'ornare', 'suspendisse', 'potenti',
];

export function TextExtractGenerateTool({
  defaultTab = 'lorem',
}: {
  defaultTab?: 'lorem' | 'slug' | 'extract' | 'dedupe-words';
}) {
  const [tab, setTab] = useState<'lorem' | 'slug' | 'extract' | 'dedupe-words'>(defaultTab);
  const [count, setCount] = useState(3);
  const [loremUnit, setLoremUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');
  const [source, setSource] = useState('');
  const [separator, setSeparator] = useState('-');
  const [extractKind, setExtractKind] = useState<'emails' | 'urls' | 'numbers'>('emails');
  const [uniqueOnly, setUniqueOnly] = useState(true);
  const [caseSensitive, setCaseSensitive] = useState(false);

  const output = useMemo(() => {
    if (tab === 'lorem') {
      const clamped = Math.max(1, Math.min(50, count));
      const makeSentence = (startIdx: number, len: number) => {
        const words: string[] = [];
        for (let i = 0; i < len; i++) {
          words.push(LOREM_WORDS[(startIdx + i * 7) % LOREM_WORDS.length]);
        }
        words[0] = words[0][0].toUpperCase() + words[0].slice(1);
        return words.join(' ') + '.';
      };
      if (loremUnit === 'words') {
        const words = Array.from({ length: clamped }, (_, i) => LOREM_WORDS[i % LOREM_WORDS.length]);
        return words.join(' ');
      }
      if (loremUnit === 'sentences') {
        return Array.from({ length: clamped }, (_, i) => makeSentence(i * 5, 10 + (i % 6))).join(' ');
      }
      return Array.from({ length: clamped }, (_, p) =>
        Array.from({ length: 4 }, (_, s) => makeSentence(p * 17 + s * 6, 11 + ((p + s) % 5))).join(' ')
      ).join('\n\n');
    }

    if (tab === 'slug') {
      const sep = separator === '_' ? '_' : '-';
      return source
        .split('\n')
        .map((line) =>
          line
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s-_]/g, '')
            .trim()
            .replace(/[\s_-]+/g, sep)
        )
        .filter(Boolean)
        .join('\n');
    }

    if (tab === 'extract') {
      let matches: string[] = [];
      if (extractKind === 'emails') {
        matches = source.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      } else if (extractKind === 'urls') {
        matches = source.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
      } else {
        matches = source.match(/-?\d+(?:[.,]\d+)?/g) || [];
      }
      const list = uniqueOnly ? Array.from(new Set(matches)) : matches;
      return list.join('\n');
    }

    // dedupe-words
    const seen = new Set<string>();
    const kept: string[] = [];
    for (const token of source.split(/\s+/).filter(Boolean)) {
      const key = caseSensitive ? token : token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        kept.push(token);
      }
    }
    return kept.join(' ');
  }, [tab, count, loremUnit, source, separator, extractKind, uniqueOnly, caseSensitive]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'lorem' as const, label: 'Lorem Ipsum' },
          { id: 'slug' as const, label: 'URL Slug' },
          { id: 'extract' as const, label: 'Extract Emails / URLs / Numbers' },
          { id: 'dedupe-words' as const, label: 'Remove Duplicate Words' },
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

      {tab === 'lorem' && (
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="lorem-count" className="block text-xs font-medium mb-1">Count (1–50)</label>
            <input
              id="lorem-count"
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Number(e.target.value) || 1)}
              className="w-28 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="lorem-unit" className="block text-xs font-medium mb-1">Unit</label>
            <select
              id="lorem-unit"
              value={loremUnit}
              onChange={(e) => setLoremUnit(e.target.value as typeof loremUnit)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="paragraphs">Paragraphs</option>
              <option value="sentences">Sentences</option>
              <option value="words">Words</option>
            </select>
          </div>
        </div>
      )}

      {tab !== 'lorem' && (
        <div className="space-y-3">
          {tab === 'slug' && (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium">Separator:</span>
              <button
                type="button"
                onClick={() => setSeparator('-')}
                className={`h-8 px-3 rounded-md border cursor-pointer ${separator === '-' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}
              >
                Hyphen (-)
              </button>
              <button
                type="button"
                onClick={() => setSeparator('_')}
                className={`h-8 px-3 rounded-md border cursor-pointer ${separator === '_' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}
              >
                Underscore (_)
              </button>
            </div>
          )}
          {tab === 'extract' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {(['emails', 'urls', 'numbers'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setExtractKind(k)}
                  className={`h-8 px-3 rounded-md border capitalize cursor-pointer ${extractKind === k ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  {k}
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 ml-2 cursor-pointer">
                <input type="checkbox" checked={uniqueOnly} onChange={(e) => setUniqueOnly(e.target.checked)} />
                Unique only
              </label>
            </div>
          )}
          {tab === 'dedupe-words' && (
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Case-sensitive matching
            </label>
          )}
          <textarea
            rows={5}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={
              tab === 'slug'
                ? 'Paste article titles (one per line) to turn into clean URL slugs…'
                : 'Paste text here…'
            }
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Result {output ? `(${output.split(/\s+/).filter(Boolean).length} items/words)` : ''}
          </span>
          <div className="flex gap-1.5">
            <CopyButton value={output} />
            <button
              type="button"
              disabled={!output}
              onClick={() => downloadText(output, `filesaathi-${tab}.txt`)}
              className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <textarea
          readOnly
          rows={tab === 'lorem' ? 10 : 6}
          value={output}
          placeholder="Output will appear here…"
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm leading-relaxed"
        />
      </div>
    </div>
  );
}

// 4. TEXT ENCRYPTION (Web Crypto PBKDF2 + AES-GCM-256)
function bytesToB64(buf: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 200_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function TextEncryptionTool() {
  const [mode, setMode] = useState<'encrypt' | 'decrypt'>('encrypt');
  const [input, setInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setError(null);
    setOutput('');
    if (!input.trim()) {
      setError('Enter text to process.');
      return;
    }
    if (passphrase.length < 4) {
      setError('Use a passphrase of at least 4 characters (12+ recommended for strong protection).');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'encrypt') {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveAesKey(passphrase, salt);
        const cipher = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          key,
          new TextEncoder().encode(input)
        );
        const payload = {
          v: 1,
          alg: 'AES-256-GCM',
          kdf: 'PBKDF2-SHA256-200k',
          salt: bytesToB64(salt),
          iv: bytesToB64(iv),
          data: bytesToB64(new Uint8Array(cipher)),
        };
        setOutput(JSON.stringify(payload));
      } else {
        const parsed = JSON.parse(input) as { v?: number; salt?: string; iv?: string; data?: string };
        if (!parsed.salt || !parsed.iv || !parsed.data) {
          throw new Error('Encrypted payload is missing required salt, IV, or ciphertext fields.');
        }
        const salt = b64ToBytes(parsed.salt);
        const iv = b64ToBytes(parsed.iv);
        const data = b64ToBytes(parsed.data);
        const key = await deriveAesKey(passphrase, salt);
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: iv as BufferSource },
          key,
          data as BufferSource
        );
        setOutput(new TextDecoder().decode(plain));
      }
    } catch {
      setError(
        mode === 'encrypt'
          ? 'Encryption failed. Ensure your browser supports Web Crypto API.'
          : 'Decryption failed. Verify that the passphrase and encrypted JSON payload are both exact.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { setMode('encrypt'); setOutput(''); setError(null); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
            mode === 'encrypt' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          <Lock className="w-3.5 h-3.5" /> Encrypt
        </button>
        <button
          type="button"
          onClick={() => { setMode('decrypt'); setOutput(''); setError(null); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
            mode === 'decrypt' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          <Unlock className="w-3.5 h-3.5" /> Decrypt
        </button>
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Web Crypto AES-256-GCM · PBKDF2 (200k)
        </span>
      </div>

      <div>
        <label htmlFor="enc-pass" className="block text-xs font-medium mb-1">Passphrase (never leaves your browser)</label>
        <input
          id="enc-pass"
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder="Enter a strong secret passphrase"
          className="w-full max-w-md h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
        />
      </div>

      <div>
        <label htmlFor="enc-body" className="block text-xs font-medium mb-1">
          {mode === 'encrypt' ? 'Plain Text' : 'Encrypted JSON Payload'}
        </label>
        <textarea
          id="enc-body"
          rows={6}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            mode === 'encrypt'
              ? 'Type sensitive notes or text to encrypt locally…'
              : '{"v":1,"alg":"AES-256-GCM",...}'
          }
          className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
        />
      </div>

      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {mode === 'encrypt' ? 'Encrypt Locally' : 'Decrypt Locally'}
      </button>

      {error && <ErrBox msg={error} />}

      {output && (
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {mode === 'encrypt' ? 'Encrypted Payload' : 'Decrypted Text'}
            </span>
            <div className="flex gap-1.5">
              <CopyButton value={output} />
              <button
                type="button"
                onClick={() => downloadText(output, mode === 'encrypt' ? 'encrypted.json' : 'decrypted.txt')}
                className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <textarea
            readOnly
            rows={5}
            value={output}
            className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs break-all"
          />
        </div>
      )}
    </div>
  );
}

// 5. CODE FORMATTER (JSON, XML, YAML, SQL, JSON↔YAML)
type XmlToken =
  | { type: 'decl' | 'comment' | 'cdata' | 'doctype' | 'open' | 'close' | 'self'; raw: string; name?: string }
  | { type: 'text'; raw: string };

function readXmlTagEnd(src: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') return i;
    }
  }
  return -1;
}

function readXmlDoctypeEnd(src: string, start: number): number {
  let quote: '"' | "'" | null = null;
  let bracketDepth = 0;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '[') {
      bracketDepth += 1;
    } else if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (ch === '>' && bracketDepth === 0) {
      return i;
    }
  }
  return -1;
}

function tokenizeXml(xml: string): XmlToken[] {
  const tokens: XmlToken[] = [];
  let i = 0;
  while (i < xml.length) {
    if (xml[i] !== '<') {
      const nextLt = xml.indexOf('<', i);
      const end = nextLt === -1 ? xml.length : nextLt;
      tokens.push({ type: 'text', raw: xml.slice(i, end) });
      i = end;
      continue;
    }
    if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i + 4);
      if (end === -1) throw new Error('XML syntax error: Unclosed comment.');
      tokens.push({ type: 'comment', raw: xml.slice(i, end + 3) });
      i = end + 3;
    } else if (xml.startsWith('<![CDATA[', i)) {
      const end = xml.indexOf(']]>', i + 9);
      if (end === -1) throw new Error('XML syntax error: Unclosed CDATA section.');
      tokens.push({ type: 'cdata', raw: xml.slice(i, end + 3) });
      i = end + 3;
    } else if (xml.startsWith('<?', i)) {
      const end = xml.indexOf('?>', i + 2);
      if (end === -1) throw new Error('XML syntax error: Unclosed processing instruction.');
      tokens.push({ type: 'decl', raw: xml.slice(i, end + 2) });
      i = end + 2;
    } else if (xml.slice(i, i + 9).toUpperCase() === '<!DOCTYPE') {
      const end = readXmlDoctypeEnd(xml, i + 9);
      if (end === -1) throw new Error('XML syntax error: Unclosed DOCTYPE declaration.');
      tokens.push({ type: 'doctype', raw: xml.slice(i, end + 1) });
      i = end + 1;
    } else if (xml.startsWith('</', i)) {
      const end = readXmlTagEnd(xml, i + 2);
      if (end === -1) throw new Error('XML syntax error: Unclosed closing tag.');
      const raw = xml.slice(i, end + 1);
      const name = raw.slice(2, -1).trim();
      tokens.push({ type: 'close', raw, name });
      i = end + 1;
    } else {
      const end = readXmlTagEnd(xml, i + 1);
      if (end === -1) throw new Error('XML syntax error: Unclosed tag.');
      const raw = xml.slice(i, end + 1);
      const inner = raw.slice(1, -1).trim();
      const nameMatch = inner.match(/^([^\s/>]+)/);
      if (!nameMatch) throw new Error('XML syntax error: Empty tag name.');
      const isSelf = inner.endsWith('/');
      tokens.push({ type: isSelf ? 'self' : 'open', raw, name: nameMatch[1] });
      i = end + 1;
    }
  }
  return tokens;
}

export function formatXmlString(xml: string, minify = false): string {
  const trimmedInput = xml.trim();
  if (!trimmedInput) throw new Error('XML syntax error: Empty input.');

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmedInput, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      throw new Error('XML syntax error: ' + (parseErr.textContent?.slice(0, 180) || 'Invalid XML'));
    }
  }

  const tokens = tokenizeXml(trimmedInput);
  // Structural tag-balance validation (also catches issues when DOMParser is unavailable)
  const stack: string[] = [];
  for (const tok of tokens) {
    if (tok.type === 'open' && tok.name) stack.push(tok.name);
    else if (tok.type === 'close' && tok.name) {
      const top = stack.pop();
      if (top !== tok.name) {
        throw new Error(`XML syntax error: Unexpected closing tag </${tok.name}>${top ? ` (expected </${top}>)` : ''}.`);
      }
    }
  }
  if (stack.length > 0) {
    throw new Error(`XML syntax error: Unclosed tag <${stack[stack.length - 1]}>.`);
  }

  if (minify) {
    return tokens
      .map((tok) => (tok.type === 'text' ? (tok.raw.trim() ? tok.raw : '') : tok.raw))
      .join('');
  }

  const lines: string[] = [];
  let indent = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'text') {
      if (!tok.raw.trim()) continue;
      lines.push('  '.repeat(indent) + tok.raw.trim());
      continue;
    }
    // Keep simple inline <tag>text</tag> or <tag><![CDATA[...]]></tag> on a single line
    if (tok.type === 'open') {
      const next = tokens[i + 1];
      const after = tokens[i + 2];
      if (next && next.type === 'text' && after && after.type === 'close' && after.name === tok.name && !next.raw.includes('\n')) {
        lines.push('  '.repeat(indent) + tok.raw + next.raw + after.raw);
        i += 2;
        continue;
      }
      if (next && next.type === 'cdata' && after && after.type === 'close' && after.name === tok.name && !next.raw.includes('\n')) {
        lines.push('  '.repeat(indent) + tok.raw + next.raw + after.raw);
        i += 2;
        continue;
      }
      if (next && next.type === 'close' && next.name === tok.name) {
        lines.push('  '.repeat(indent) + tok.raw + next.raw);
        i += 1;
        continue;
      }
      lines.push('  '.repeat(indent) + tok.raw);
      indent += 1;
    } else if (tok.type === 'close') {
      indent = Math.max(0, indent - 1);
      lines.push('  '.repeat(indent) + tok.raw);
    } else {
      // decl, doctype, comment, cdata, self-closing — preserved verbatim
      lines.push('  '.repeat(indent) + tok.raw);
    }
  }
  return lines.join('\n').trim();
}

type SqlToken =
  | { type: 'ws' | 'string' | 'ident' | 'line-comment' | 'block-comment' | 'word' | 'punct' | 'other'; raw: string };

function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /\s/.test(sql[j])) j++;
      tokens.push({ type: 'ws', raw: sql.slice(i, j) });
      i = j;
      continue;
    }
    // Line comment -- ...
    if (ch === '-' && next === '-') {
      let j = i + 2;
      while (j < sql.length && sql[j] !== '\n') j++;
      tokens.push({ type: 'line-comment', raw: sql.slice(i, j) });
      i = j;
      continue;
    }
    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      tokens.push({ type: 'block-comment', raw: sql.slice(i, stop) });
      i = stop;
      continue;
    }
    // PostgreSQL dollar-quoted string $tag$...$tag$
    if (ch === '$') {
      const m = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        if (end !== -1) {
          tokens.push({ type: 'string', raw: sql.slice(i, end + tag.length) });
          i = end + tag.length;
          continue;
        }
      }
    }
    // Single-quoted string literal (handles '' and \')
    if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === '\\' && j + 1 < sql.length) {
          j += 2;
        } else if (sql[j] === "'" && sql[j + 1] === "'") {
          j += 2;
        } else if (sql[j] === "'") {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      tokens.push({ type: 'string', raw: sql.slice(i, j) });
      i = j;
      continue;
    }
    // Double-quoted or backtick identifier
    if (ch === '"' || ch === '`') {
      const q = ch;
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === q && sql[j + 1] === q) {
          j += 2;
        } else if (sql[j] === q) {
          j += 1;
          break;
        } else {
          j += 1;
        }
      }
      tokens.push({ type: 'ident', raw: sql.slice(i, j) });
      i = j;
      continue;
    }
    // SQL Server bracket identifier [...]
    if (ch === '[') {
      const end = sql.indexOf(']', i + 1);
      if (end !== -1) {
        tokens.push({ type: 'ident', raw: sql.slice(i, end + 1) });
        i = end + 1;
        continue;
      }
    }
    // Punctuation
    if (ch === '(' || ch === ')' || ch === ',' || ch === ';') {
      tokens.push({ type: 'punct', raw: ch });
      i += 1;
      continue;
    }
    // Word / identifier / keyword
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      tokens.push({ type: 'word', raw: sql.slice(i, j) });
      i = j;
      continue;
    }
    // Numbers & operators
    tokens.push({ type: 'other', raw: ch });
    i += 1;
  }
  return tokens;
}

const SQL_MULTI_CLAUSES = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['INNER', 'JOIN'],
  ['FULL', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
];

const SQL_SINGLE_CLAUSES = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'HAVING', 'LIMIT', 'OFFSET', 'UNION',
  'VALUES', 'SET', 'ON', 'AND', 'OR', 'UPDATE', 'WITH',
]);

export function formatSqlString(sql: string, minify = false): string {
  const tokens = tokenizeSql(sql);

  if (minify) {
    let out = '';
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === 'ws') {
        if (out.length > 0 && !out.endsWith(' ') && !out.endsWith('\n')) {
          out += ' ';
        }
        continue;
      }
      out += tok.raw;
      if (tok.type === 'line-comment') {
        out += '\n';
      }
    }
    return out.trim();
  }

  const nonWs: SqlToken[] = tokens.filter((t) => t.type !== 'ws');
  const outParts: string[] = [];
  let parenDepth = 0;
  let inSelectList = false;

  const ensureNewline = () => {
    const last = outParts[outParts.length - 1] ?? '';
    if (outParts.length > 0 && !last.endsWith('\n')) {
      if (last === ' ') outParts.pop();
      outParts.push('\n');
    }
  };

  const appendSpaceIfNeeded = () => {
    const last = outParts[outParts.length - 1] ?? '';
    if (last && !last.endsWith('\n') && !last.endsWith(' ') && last !== '(') {
      outParts.push(' ');
    }
  };

  for (let i = 0; i < nonWs.length; i++) {
    const tok = nonWs[i];

    if (tok.type === 'line-comment') {
      appendSpaceIfNeeded();
      outParts.push(tok.raw, '\n');
      continue;
    }
    if (tok.type === 'block-comment') {
      appendSpaceIfNeeded();
      outParts.push(tok.raw, ' ');
      continue;
    }
    if (tok.type === 'punct') {
      if (tok.raw === '(') {
        appendSpaceIfNeeded();
        outParts.push('(');
        parenDepth += 1;
      } else if (tok.raw === ')') {
        if (outParts[outParts.length - 1] === ' ') outParts.pop();
        outParts.push(')');
        parenDepth = Math.max(0, parenDepth - 1);
      } else if (tok.raw === ',') {
        if (outParts[outParts.length - 1] === ' ') outParts.pop();
        if (parenDepth === 0 && inSelectList) {
          outParts.push(',\n  ');
        } else {
          outParts.push(', ');
        }
      } else if (tok.raw === ';') {
        if (outParts[outParts.length - 1] === ' ') outParts.pop();
        outParts.push(';\n\n');
        inSelectList = false;
      }
      continue;
    }

    if (tok.type === 'word') {
      const upper = tok.raw.toUpperCase();
      // Check multi-word SQL clauses first
      let matchedMulti: string[] | null = null;
      for (const phrase of SQL_MULTI_CLAUSES) {
        if (upper !== phrase[0]) continue;
        let ok = true;
        for (let k = 1; k < phrase.length; k++) {
          const nextTok = nonWs[i + k];
          if (!nextTok || nextTok.type !== 'word' || nextTok.raw.toUpperCase() !== phrase[k]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          matchedMulti = phrase;
          break;
        }
      }
      if (matchedMulti) {
        if (parenDepth === 0) ensureNewline();
        else appendSpaceIfNeeded();
        outParts.push(matchedMulti.join(' '));
        i += matchedMulti.length - 1;
        inSelectList = false;
        continue;
      }
      if (SQL_SINGLE_CLAUSES.has(upper) && parenDepth === 0) {
        ensureNewline();
        if (upper === 'AND' || upper === 'OR') {
          outParts.push(`  ${upper}`);
        } else {
          outParts.push(upper);
        }
        inSelectList = upper === 'SELECT';
        continue;
      }
      appendSpaceIfNeeded();
      outParts.push(tok.raw);
      continue;
    }

    // String literals, quoted identifiers, numbers, operators — preserved verbatim
    const prev = nonWs[i - 1];
    const tightBefore =
      tok.type === 'other' &&
      (tok.raw === '.' || (prev && prev.type === 'other' && /[=<>!+\-*/]/.test(prev.raw) && /[=<>!+\-*/]/.test(tok.raw)));
    const afterDot = prev && prev.type === 'other' && prev.raw === '.';
    if (!tightBefore && !afterDot) {
      appendSpaceIfNeeded();
    }
    outParts.push(tok.raw);
  }

  return outParts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function CodeFormatterTool({
  defaultMode = 'json',
}: {
  defaultMode?: 'json' | 'xml' | 'yaml' | 'sql' | 'json-yaml';
}) {
  const [mode, setMode] = useState<typeof defaultMode>(defaultMode);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (action: 'format' | 'minify' | 'to-yaml' | 'to-json') => {
    setError(null);
    setStatus(null);
    if (!input.trim()) {
      setError('Paste input code first.');
      return;
    }
    try {
      if (mode === 'json') {
        const parsed = JSON.parse(input);
        setOutput(action === 'minify' ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2));
        setStatus('Valid JSON');
      } else if (mode === 'xml') {
        setOutput(formatXmlString(input, action === 'minify'));
        setStatus(action === 'minify' ? 'Valid XML (minified)' : 'Valid XML');
      } else if (mode === 'sql') {
        setOutput(formatSqlString(input, action === 'minify'));
        setStatus(action === 'minify' ? 'SQL minified' : 'SQL formatted');
      } else if (mode === 'yaml' || mode === 'json-yaml') {
        const yaml = await import('js-yaml');
        if (action === 'to-json') {
          const parsed = yaml.load(input);
          setOutput(JSON.stringify(parsed, null, 2));
          setStatus('Converted YAML → JSON');
        } else if (action === 'to-yaml') {
          const parsed = JSON.parse(input);
          setOutput(yaml.dump(parsed, { indent: 2, lineWidth: 100 }));
          setStatus('Converted JSON → YAML');
        } else {
          const parsed = yaml.load(input);
          setOutput(yaml.dump(parsed, { indent: 2, lineWidth: 100 }));
          setStatus('Valid YAML');
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Syntax error while processing input.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'json' as const, label: 'JSON' },
          { id: 'xml' as const, label: 'XML' },
          { id: 'yaml' as const, label: 'YAML' },
          { id: 'json-yaml' as const, label: 'JSON ↔ YAML' },
          { id: 'sql' as const, label: 'SQL' },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => { setMode(m.id); setError(null); setStatus(null); }}
            className={`h-9 px-3.5 rounded-lg text-xs font-medium border cursor-pointer ${
              mode === m.id ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label htmlFor="code-in" className="block text-xs font-semibold mb-1.5">Input</label>
          <textarea
            id="code-in"
            rows={12}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Paste ${mode.toUpperCase()} here…`}
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs leading-relaxed"
          />
        </div>
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs font-semibold">Output {status && <span className="text-emerald-600 font-normal ml-2">· {status}</span>}</span>
            <div className="flex gap-1.5">
              <CopyButton value={output} />
              <button
                type="button"
                disabled={!output}
                onClick={() =>
                  downloadText(
                    output,
                    `formatted.${mode === 'json' ? 'json' : mode === 'xml' ? 'xml' : mode === 'sql' ? 'sql' : 'txt'}`
                  )
                }
                className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <textarea
            readOnly
            rows={12}
            value={output}
            placeholder="Formatted output appears here…"
            className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-xs leading-relaxed"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {mode !== 'json-yaml' ? (
          <>
            <button
              type="button"
              onClick={() => runAction('format')}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
            >
              Format &amp; Validate
            </button>
            {mode !== 'yaml' && (
              <button
                type="button"
                onClick={() => runAction('minify')}
                className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Minify
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => runAction('to-yaml')}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer"
            >
              JSON → YAML
            </button>
            <button
              type="button"
              onClick={() => runAction('to-json')}
              className="h-10 px-5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              YAML → JSON
            </button>
          </>
        )}
      </div>

      {error && <ErrBox msg={error} />}
    </div>
  );
}

// 6. ZIP ARCHIVE CREATOR
export function ZipCreatorTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [zipName, setZipName] = useState('filesaathi-archive');
  const [level, setLevel] = useState(6);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; rawBytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addFiles = (incoming: File[]) => {
    setFiles((prev) => [...prev, ...incoming]);
    setResult(null);
    setError(null);
  };

  const buildZip = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      let rawBytes = 0;
      const usedNames = new Map<string, number>();
      for (const f of files) {
        rawBytes += f.size;
        let name = f.name;
        const seen = usedNames.get(name) || 0;
        if (seen > 0) {
          const dot = name.lastIndexOf('.');
          name = dot > 0 ? `${name.slice(0, dot)}-${seen}${name.slice(dot)}` : `${name}-${seen}`;
        }
        usedNames.set(f.name, seen + 1);
        zip.file(name, await f.arrayBuffer());
      }
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: level > 0 ? 'DEFLATE' : 'STORE',
        compressionOptions: { level },
      });
      setResult({ blob, rawBytes });
    } catch {
      setError('Could not create ZIP archive.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <FileDropzone
        multiple
        title="Add one or more files to package into a ZIP"
        formatsLabel="Any file type · Processed locally in browser"
        onFiles={addFiles}
      />

      {files.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {files.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-medium">{f.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{formatBytes(f.size)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove file"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="zip-name" className="block text-xs font-medium mb-1">Archive Filename</label>
              <input
                id="zip-name"
                type="text"
                value={zipName}
                onChange={(e) => setZipName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label htmlFor="zip-lvl" className="block text-xs font-medium mb-1">
                Compression Level: <span className="font-mono">{level}</span> ({level === 0 ? 'Store' : level <= 3 ? 'Fast' : level <= 6 ? 'Balanced' : 'Maximum'})
              </label>
              <input
                id="zip-lvl"
                type="range"
                min={0}
                max={9}
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={buildZip}
              disabled={busy}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileArchive className="w-4 h-4" />}
              Create ZIP ({files.length} files)
            </button>
            <button
              type="button"
              onClick={() => { setFiles([]); setResult(null); }}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
            >
              Clear List
            </button>
          </div>
        </div>
      )}

      {error && <ErrBox msg={error} />}

      {result && (
        <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <div className="font-semibold text-emerald-900 dark:text-emerald-200">ZIP ready</div>
            <div className="text-xs text-emerald-800 dark:text-emerald-300 font-mono">
              Original: {formatBytes(result.rawBytes)} → Archive: {formatBytes(result.blob.size)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, `${sanitizeBaseName(zipName)}.zip`)}
            className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download .zip
          </button>
        </div>
      )}
    </div>
  );
}

// 7. ZIP EXTRACTOR & INSPECTOR
export function safeExtractFilename(entryPath: string): string {
  const normalized = entryPath.replace(/\\/g, '/');
  const parts = normalized.split('/').filter((p) => p && p !== '.' && p !== '..');
  const last = parts[parts.length - 1] || 'extracted-file';
  return last.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || 'extracted-file';
}

export function ZipExtractorTool() {
  const [archiveName, setArchiveName] = useState('');
  const [entries, setEntries] = useState<Array<{ name: string; dir: boolean; uncompressedSize: number | null; getBlob: () => Promise<Blob> }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onZip = async (files: File[]) => {
    setBusy(true);
    setError(null);
    setEntries([]);
    try {
      const f = files[0];
      setArchiveName(f.name);
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(await f.arrayBuffer());
      const rawEntries: Array<{ name: string; dir: boolean; entry: { async: (type: 'blob' | 'uint8array') => Promise<Blob | Uint8Array> } }> = [];
      zip.forEach((relPath, entry) => {
        rawEntries.push({
          name: relPath,
          dir: entry.dir,
          entry: entry as unknown as { async: (type: 'blob' | 'uint8array') => Promise<Blob | Uint8Array> },
        });
      });

      // Compute exact uncompressed sizes via supported JSZip public API within a safe memory budget
      const MAX_EAGER_ARCHIVE_BYTES = 15 * 1024 * 1024;
      const MAX_EAGER_FILES = 100;
      const MAX_EAGER_TOTAL_UNCOMPRESSED = 50 * 1024 * 1024;
      const fileEntries = rawEntries.filter((e) => !e.dir);
      const canMeasureEagerly = f.size <= MAX_EAGER_ARCHIVE_BYTES && fileEntries.length <= MAX_EAGER_FILES;

      let totalUncompressed = 0;
      const list: typeof entries = [];
      for (const item of rawEntries) {
        let size: number | null = null;
        if (!item.dir && canMeasureEagerly && totalUncompressed < MAX_EAGER_TOTAL_UNCOMPRESSED) {
          const data = (await item.entry.async('uint8array')) as Uint8Array;
          size = data.byteLength;
          totalUncompressed += size;
        }
        list.push({
          name: item.name,
          dir: item.dir,
          uncompressedSize: size,
          getBlob: async () => (await item.entry.async('blob')) as Blob,
        });
      }
      setEntries(list);
    } catch {
      setError('Could not read this ZIP file. Encrypted or corrupted archives are not supported.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <FileDropzone
        accept=".zip,application/zip"
        title="Upload a ZIP archive to inspect and extract"
        formatsLabel="ZIP (.zip) · Extracted locally in your browser"
        onFiles={onZip}
      />

      {busy && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Reading archive contents…
        </div>
      )}

      {error && <ErrBox msg={error} />}

      {entries.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {archiveName} — {entries.filter((e) => !e.dir).length} file(s)
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {entries
              .filter((e) => !e.dir)
              .map((entry) => (
                <div key={entry.name} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs">{entry.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {entry.uncompressedSize !== null ? formatBytes(entry.uncompressedSize) : 'Size calculated on extract'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const blob = await entry.getBlob();
                      setEntries((prev) =>
                        prev.map((e) => (e.name === entry.name ? { ...e, uncompressedSize: blob.size } : e))
                      );
                      downloadBlob(blob, safeExtractFilename(entry.name));
                    }}
                    className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Extract
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 8. FILE & TEXT HASH GENERATOR (Web Crypto SHA-1, SHA-256, SHA-384, SHA-512)
function bufToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function FileHashGeneratorTool() {
  const [source, setSource] = useState<'text' | 'file'>('file');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [expected, setExpected] = useState('');
  const [busy, setBusy] = useState(false);

  const computeAll = async (buffer: ArrayBuffer) => {
    setBusy(true);
    try {
      const algos = ['SHA-256', 'SHA-512', 'SHA-384', 'SHA-1'] as const;
      const out: Record<string, string> = {};
      for (const alg of algos) {
        const digest = await crypto.subtle.digest(alg, buffer);
        out[alg] = bufToHex(digest);
      }
      setHashes(out);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (files: File[]) => {
    const f = files[0];
    setFileName(f.name);
    await computeAll(await f.arrayBuffer());
  };

  const matchedAlgo = expected.trim()
    ? Object.entries(hashes).find(([, val]) => val.toLowerCase() === expected.trim().toLowerCase())?.[0]
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setSource('file'); setHashes({}); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium border cursor-pointer ${
            source === 'file' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          Hash File
        </button>
        <button
          type="button"
          onClick={() => { setSource('text'); setHashes({}); }}
          className={`h-9 px-4 rounded-lg text-xs font-medium border cursor-pointer ${
            source === 'text' ? 'bg-blue-700 text-white border-blue-700' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          Hash Text
        </button>
      </div>

      {source === 'file' ? (
        <FileDropzone
          title="Drop any file to compute local SHA checksums"
          formatsLabel="Any file · Computed via Web Crypto SubtleCrypto"
          onFiles={onFile}
        />
      ) : (
        <div className="space-y-2">
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter text to hash…"
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button
            type="button"
            onClick={() => computeAll(new TextEncoder().encode(text).buffer)}
            className="h-9 px-4 rounded-lg bg-blue-700 text-white text-xs font-medium cursor-pointer"
          >
            Generate Hashes
          </button>
        </div>
      )}

      {busy && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Computing digests…
        </div>
      )}

      {Object.keys(hashes).length > 0 && (
        <div className="space-y-3">
          {fileName && source === 'file' && (
            <div className="text-xs text-slate-500">File: <span className="font-medium text-slate-800 dark:text-slate-200">{fileName}</span></div>
          )}
          {Object.entries(hashes).map(([alg, val]) => (
            <div key={alg} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{alg}</span>
                <CopyButton value={val} />
              </div>
              <div className="font-mono text-[11px] break-all text-slate-800 dark:text-slate-200">{val}</div>
            </div>
          ))}

          <div>
            <label htmlFor="hash-verify" className="block text-xs font-medium mb-1">Optional: Verify Expected Checksum</label>
            <input
              id="hash-verify"
              type="text"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="Paste expected SHA-256 / SHA-512 / SHA-1 checksum…"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
            />
            {expected.trim() && (
              <p className={`text-xs mt-1.5 font-medium ${matchedAlgo ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                {matchedAlgo ? `Checksum matches ${matchedAlgo}.` : 'Checksum does not match any generated SHA digest.'}
              </p>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Uses standard browser Web Crypto API (SHA-1, SHA-256, SHA-384, SHA-512). MD5 is omitted because it is cryptographically broken and unsupported by SubtleCrypto.
          </p>
        </div>
      )}
    </div>
  );
}

// 9. CSV VIEWER & EDITOR
function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    const next = csv[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        if (ch === '\r') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function serializeCsv(rows: string[][]): string {
  return rows
    .map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(','))
    .join('\n');
}

export function CsvViewerEditorTool() {
  const [rows, setRows] = useState<string[][]>([
    ['Name', 'Department', 'Score'],
    ['Aarav Sharma', 'Computer Science', '92'],
    ['Meera Nair', 'Electronics', '88'],
  ]);
  const [fileName, setFileName] = useState('table-data');

  const onFile = async (files: File[]) => {
    const f = files[0];
    setFileName(sanitizeBaseName(f.name));
    const parsed = parseCsvRows(await f.text());
    if (parsed.length > 0) {
      const maxCols = Math.max(...parsed.map((r) => r.length));
      setRows(parsed.map((r) => [...r, ...Array(maxCols - r.length).fill('')]));
    }
  };

  const updateCell = (r: number, c: number, val: string) => {
    setRows((prev) => prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row)));
  };

  const sortByCol = (c: number) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      const [header, ...body] = prev;
      const sorted = [...body].sort((a, b) => (a[c] || '').localeCompare(b[c] || '', undefined, { numeric: true }));
      return [header, ...sorted];
    });
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        compact
        accept=".csv,text/csv"
        title="Upload a CSV file to view and edit"
        formatsLabel="CSV (.csv) · Or edit the sample table directly"
        onFiles={onFile}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, Array(prev[0]?.length || 3).fill('')])}
          className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Row
        </button>
        <button
          type="button"
          onClick={() => setRows((prev) => prev.map((r, i) => [...r, i === 0 ? `Col ${r.length + 1}` : '']))}
          className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Column
        </button>
        <button
          type="button"
          onClick={() => downloadText(serializeCsv(rows), `${fileName}.csv`, 'text/csv;charset=utf-8')}
          className="h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 ml-auto cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-xs border-collapse">
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className={ri === 0 ? 'bg-slate-100 dark:bg-slate-800/80 font-semibold' : 'border-t border-slate-200 dark:border-slate-800'}>
                <td className="px-2 py-1 text-slate-400 font-mono text-center w-10 border-r border-slate-200 dark:border-slate-800">
                  {ri === 0 ? '#' : ri}
                </td>
                {row.map((cell, ci) => (
                  <td key={ci} className="p-0 border-r border-slate-200 dark:border-slate-800 min-w-[120px]">
                    <div className="flex items-center">
                      <input
                        type="text"
                        value={cell}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className="w-full px-2.5 py-2 bg-transparent focus:outline-none focus:bg-blue-50/60 dark:focus:bg-blue-950/30"
                      />
                      {ri === 0 && (
                        <button
                          type="button"
                          title="Sort column"
                          onClick={() => sortByCol(ci)}
                          className="px-1.5 text-[10px] text-slate-400 hover:text-blue-700 cursor-pointer"
                        >
                          ↑↓
                        </button>
                      )}
                    </div>
                  </td>
                ))}
                <td className="px-1 text-center w-9">
                  {ri > 0 && (
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== ri))}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Delete row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
