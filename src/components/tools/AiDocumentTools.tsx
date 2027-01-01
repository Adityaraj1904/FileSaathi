import { AlertCircle, Check, Copy, Info, Loader2, Send, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractPdfText } from '../../lib/pdfEngine';
import { AiConsentGate } from '../tool/AiConsentGate';
import { FileDropzone } from '../tool/FileDropzone';

type AiTask =
  | 'summarize'
  | 'chat'
  | 'resume'
  | 'notification'
  | 'translate'
  | 'study-guide'
  | 'quiz-flashcards'
  | 'cover-letter'
  | 'rewrite'
  | 'grammar'
  | 'meeting-notes'
  | 'doc-compare'
  | 'table-extract';

interface TaskPolicySummary {
  label: string;
  baseCost: number;
  longThresholdChars: number | null;
  longCost: number | null;
  veryLongThresholdChars: number | null;
  veryLongCost: number | null;
  maxInputChars: number;
}

interface AiCreditSnapshot {
  balance: number;
  maxCredits: number;
  dailyRefill: number;
  nextRefillAt: string;
  sessionDailyRequestsRemaining: number;
  sessionDailyCreditsRemaining: number;
  aiAvailable: boolean;
  availabilityReason: string | null;
  model: string;
  globalRemainingRequests: number;
  ipSessionLimitHit?: boolean;
  policies?: Record<string, TaskPolicySummary>;
}

function estimateCostFromPolicy(policy: TaskPolicySummary | undefined, totalChars: number): number {
  if (!policy) return 1;
  if (policy.veryLongThresholdChars && policy.veryLongCost && totalChars > policy.veryLongThresholdChars) {
    return policy.veryLongCost;
  }
  if (policy.longThresholdChars && policy.longCost && totalChars > policy.longThresholdChars) {
    return policy.longCost;
  }
  return policy.baseCost;
}

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function AiDocumentTool({ task }: { task: AiTask }) {
  const [text, setText] = useState('');
  const [textB, setTextB] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Hindi');
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [consent, setConsent] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState('');
  const [fileName, setFileName] = useState('');
  const [copied, setCopied] = useState(false);

  const [statusLoading, setStatusLoading] = useState(true);
  const [creditStatus, setCreditStatus] = useState<AiCreditSnapshot | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastCostCharged, setLastCostCharged] = useState<number | null>(null);

  const [policies, setPolicies] = useState<Record<string, TaskPolicySummary>>({});
  const lastRequestRef = useRef<{ sig: string; id: string } | null>(null);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/ai/status', {
        method: 'GET',
        credentials: 'include',
        headers: { 'X-Requested-With': 'FileSaathi' },
      });
      if (!res.ok) {
        throw new Error('Could not check AI credit balance right now.');
      }
      const data = (await res.json()) as AiCreditSnapshot;
      setCreditStatus(data);
      if (data.policies) setPolicies(data.policies);
    } catch {
      setStatusError('Unable to reach the AI status service. All 131 non-AI tools continue working normally.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const totalChars = useMemo(
    () =>
      text.trim().length +
      (task === 'doc-compare' ? textB.trim().length : 0) +
      (task === 'resume' || task === 'cover-letter' ? jobDescription.trim().length : 0) +
      (task === 'chat' ? question.trim().length : 0),
    [task, text, textB, jobDescription, question]
  );

  const currentPolicy = policies[task];
  const estimatedCost = useMemo(() => estimateCostFromPolicy(currentPolicy, totalChars), [currentPolicy, totalChars]);
  const exceedsMaxChars = Boolean(currentPolicy && totalChars > currentPolicy.maxInputChars);
  const insufficientCredits = Boolean(creditStatus && creditStatus.balance < estimatedCost);
  const aiUnavailable = !creditStatus || !creditStatus.aiAvailable;
  const ipCapReached = Boolean(creditStatus?.ipSessionLimitHit);

  const handleLoadFile = async (files: File[]) => {
    const f = files[0];
    setError(null);
    setFileName(f.name);
    if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
      setExtracting(true);
      try {
        const pages = await extractPdfText(f);
        const combined = pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n').trim();
        if (!combined) {
          setError('No selectable text was found in this PDF. It may be a scanned image PDF.');
        } else {
          setText(combined);
        }
      } catch {
        setError('Could not read text from this PDF. It may be encrypted or damaged.');
      } finally {
        setExtracting(false);
      }
    } else {
      setText(await f.text());
    }
  };

  const runAi = async () => {
    if (busy) return;
    if (!consent) {
      setError('Please check the consent box above before sending text for cloud AI processing.');
      return;
    }
    if (!text.trim()) {
      setError('Upload a file or paste text first.');
      return;
    }
    if (task === 'chat' && !question.trim()) {
      setError('Enter a question about the document.');
      return;
    }
    if (task === 'doc-compare' && !textB.trim()) {
      setError('Paste Document B text to compare.');
      return;
    }
    if (exceedsMaxChars && currentPolicy) {
      setError(`Input exceeds this tool’s ${currentPolicy.maxInputChars.toLocaleString()}-character limit. Shorten the text and try again. No credits were deducted.`);
      return;
    }
    if (aiUnavailable) {
      setError(creditStatus?.availabilityReason || 'AI features are temporarily unavailable and will return in a future update.');
      return;
    }
    if (insufficientCredits && creditStatus) {
      setError(`This task requires ${estimatedCost} credit${estimatedCost === 1 ? '' : 's'}, and you have ${creditStatus.balance}. Credits refill +${creditStatus.dailyRefill} daily (max ${creditStatus.maxCredits}).`);
      return;
    }

    const payloadSig = JSON.stringify([task, text.length, text.slice(0, 64), textB.length, question, jobDescription.length, targetLanguage, history.length]);
    let requestId: string;
    if (lastRequestRef.current && lastRequestRef.current.sig === payloadSig) {
      requestId = lastRequestRef.current.id;
    } else {
      requestId = createRequestId();
      lastRequestRef.current = { sig: payloadSig, id: requestId };
    }

    setBusy(true);
    setError(null);
    setLastCostCharged(null);
    try {
      const res = await fetch('/api/ai/process', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FileSaathi',
        },
        body: JSON.stringify({
          task,
          text,
          textB: task === 'doc-compare' ? textB : undefined,
          targetLanguage: task === 'translate' ? targetLanguage : undefined,
          question: task === 'chat' ? question : undefined,
          jobDescription: task === 'resume' || task === 'cover-letter' ? jobDescription : undefined,
          history: task === 'chat' ? history : undefined,
          consentAccepted: consent,
          requestId,
        }),
      });
      const data = await res.json();
      if (data.credits) {
        setCreditStatus((prev) => ({
          ...(prev || {}),
          ...data.credits,
          policies: prev?.policies,
        }));
      }
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) {
          lastRequestRef.current = null;
        }
        throw new Error(data.error || 'AI processing failed. No credits were deducted.');
      }

      lastRequestRef.current = null;
      if (typeof data.costCharged === 'number') {
        setLastCostCharged(data.costCharged);
      }

      if (task === 'chat') {
        setHistory((prev) => [
          ...prev,
          { role: 'user', text: question.trim() },
          { role: 'assistant', text: data.result },
        ]);
        setQuestion('');
      } else {
        setResult(data.result);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach AI processing service. No credits were deducted.');
    } finally {
      setBusy(false);
    }
  };

  const labelMap: Record<AiTask, string> = {
    summarize: 'Generate Summary',
    chat: 'Ask Question',
    resume: 'Analyze Resume',
    notification: 'Extract Requirements',
    translate: 'Translate Text',
    'study-guide': 'Generate Study Guide',
    'quiz-flashcards': 'Create Quiz & Flashcards',
    'cover-letter': 'Draft Cover Letter',
    rewrite: 'Rewrite & Improve',
    grammar: 'Check Grammar',
    'meeting-notes': 'Structure Meeting Notes',
    'doc-compare': 'Compare Documents',
    'table-extract': 'Extract Tables to CSV',
  };
  const buttonLabel = labelMap[task];

  const isSubmitDisabled =
    busy ||
    !consent ||
    !text.trim() ||
    exceedsMaxChars ||
    aiUnavailable ||
    insufficientCredits ||
    ipCapReached ||
    (task === 'chat' && !question.trim()) ||
    (task === 'doc-compare' && !textB.trim());

  const handleCopy = () => {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Compact Anonymous AI Credit Status Bar */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            {statusLoading && !creditStatus ? (
              <span className="text-slate-500">Checking anonymous AI credits…</span>
            ) : creditStatus ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                  {creditStatus.balance} / {creditStatus.maxCredits} credits
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  +{creditStatus.dailyRefill} daily refill · unused credits carry forward
                </span>
              </div>
            ) : (
              <span className="text-slate-500">{statusError || 'AI credits unavailable.'}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentPolicy && (
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              Cost: <strong className={insufficientCredits ? 'text-red-700 dark:text-red-400' : 'text-blue-700 dark:text-blue-400'}>{estimatedCost} credit{estimatedCost === 1 ? '' : 's'}</strong>
            </span>
          )}
          {creditStatus && (
            <span className={`font-medium ${creditStatus.aiAvailable ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
              · {creditStatus.aiAvailable ? 'Available' : 'Temporarily Unavailable'}
            </span>
          )}
        </div>
      </div>

      {creditStatus && !creditStatus.aiAvailable && (
        <div role="status" className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{creditStatus.availabilityReason}</span>
        </div>
      )}

      {ipCapReached && (
        <div role="status" className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Too many new anonymous sessions were created from this network today. Return to your existing session or try again tomorrow. All 131 non-AI tools remain free.</span>
        </div>
      )}

      <FileDropzone
        compact
        accept="application/pdf,.pdf,.txt,.md,text/plain"
        title="Load a PDF or text file (extracted locally first)"
        formatsLabel="Nothing is uploaded automatically — review the extracted text below first"
        onFiles={handleLoadFile}
      />

      {extracting && (
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Extracting text locally in your browser…
        </div>
      )}

      <div>
        <div className="flex flex-wrap justify-between gap-2 text-xs font-medium mb-1">
          <label htmlFor="ai-src-text">
            {task === 'resume' || task === 'cover-letter'
              ? 'Resume / Background Text'
              : task === 'notification'
              ? 'Official Notification Text'
              : task === 'doc-compare'
              ? 'Document A Text'
              : 'Document Text'}
            {fileName && <span className="text-slate-400 font-normal ml-2">({fileName})</span>}
          </label>
          <span className={`font-mono tabular-nums ${exceedsMaxChars ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-slate-500'}`}>
            {text.length.toLocaleString()} chars
            {currentPolicy ? ` / ${currentPolicy.maxInputChars.toLocaleString()} max` : ''}
          </span>
        </div>
        <textarea
          id="ai-src-text"
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste document text here, or load a file above…"
          className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
        />
      </div>

      {task === 'doc-compare' && (
        <div>
          <label htmlFor="ai-text-b" className="block text-xs font-medium mb-1">Document B Text (Revised / Second Version)</label>
          <textarea
            id="ai-text-b"
            rows={6}
            value={textB}
            onChange={(e) => setTextB(e.target.value)}
            placeholder="Paste the second document version to compare against Document A…"
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
          />
        </div>
      )}

      {task === 'translate' && (
        <div className="max-w-xs">
          <label htmlFor="ai-lang" className="block text-xs font-medium mb-1">Target Language</label>
          <select
            id="ai-lang"
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {['Hindi', 'English', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'Spanish', 'French', 'German', 'Arabic', 'Japanese'].map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>
      )}

      {(task === 'resume' || task === 'cover-letter') && (
        <div>
          <label htmlFor="ai-jd" className="block text-xs font-medium mb-1">Target Job Description (optional)</label>
          <textarea
            id="ai-jd"
            rows={4}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste a job description to align requirements…"
            className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
        </div>
      )}

      <AiConsentGate accepted={consent} onChange={setConsent} charCount={totalChars} />

      {insufficientCredits && creditStatus && !aiUnavailable && (
        <div role="status" className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            You have {creditStatus.balance} credit{creditStatus.balance === 1 ? '' : 's'}, and this task needs {estimatedCost}. You receive +{creditStatus.dailyRefill} daily refill credits (unused carry forward up to {creditStatus.maxCredits}). All 131 non-AI tools stay completely free.
          </span>
        </div>
      )}

      {task === 'chat' && (
        <div className="space-y-3">
          {history.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {history.map((m, i) => (
                <div key={i} className={`p-3.5 text-sm leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'bg-slate-50 dark:bg-slate-900 font-medium' : 'bg-white dark:bg-slate-950'}`}>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                    {m.role === 'user' ? 'You' : 'AI Document Answer'}
                  </div>
                  {m.text}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !isSubmitDisabled) runAi(); }}
              placeholder="Ask a question strictly based on this document…"
              className="flex-1 min-w-0 h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <button
              type="button"
              onClick={runAi}
              disabled={isSubmitDisabled}
              className="h-11 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {buttonLabel}
              <span className="text-xs opacity-90 font-mono">({estimatedCost} cr)</span>
            </button>
          </div>
        </div>
      )}

      {task !== 'chat' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={runAi}
            disabled={isSubmitDisabled}
            className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {busy ? 'Processing…' : `${buttonLabel} (${estimatedCost} credit${estimatedCost === 1 ? '' : 's'})`}
          </button>
          {lastCostCharged !== null && (
            <span className="text-xs text-slate-500 font-mono">
              Used {lastCostCharged} credit{lastCostCharged === 1 ? '' : 's'}
            </span>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {task !== 'chat' && result && (
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">AI Output</span>
            <button type="button" onClick={handleCopy} className="h-8 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-200">
            {result}
          </div>
          {task === 'notification' && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Verification reminder: AI extraction can miss footnotes or amendments. Always verify every date, fee, eligibility criterion, and upload limit against the original official notification PDF.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
