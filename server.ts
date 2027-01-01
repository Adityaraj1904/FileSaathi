import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  AiQuotaStore,
  TASK_POLICIES,
  calculateTaskCost,
  isValidAiTask,
  type AiTaskId,
} from './server/aiQuota.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

// Trust reverse proxy headers (Cloud Run / AI Studio preview) for accurate client IP & host checks
app.set('trust proxy', 1);

// Keep JSON payload size strictly bounded to avoid excessive memory usage
app.use(express.json({ limit: '512kb' }));

// Security headers (avoid X-Frame-Options because preview runs inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const quota = new AiQuotaStore();

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.trim().length > 10);
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getClientIp(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isSameOriginOrCustomHeader(req: express.Request): boolean {
  const xrw = req.get('x-requested-with');
  if (xrw === 'FileSaathi') return true;
  const origin = req.get('origin');
  if (!origin) return true; // Non-browser curl/server clients without Origin header
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function mapUpstreamError(err: unknown): { status: number; code: string; message: string; isQuotaExhausted: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'AI_REQUEST_TIMEOUT') {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'The AI request took too long and was cancelled. No credits were deducted. Please try again with shorter text.',
      isQuotaExhausted: false,
    };
  }
  if (/RESOURCE_EXHAUSTED|quota|429/i.test(raw)) {
    return {
      status: 429,
      code: 'UPSTREAM_QUOTA_EXHAUSTED',
      message: 'The free daily AI quota is temporarily exhausted. No credits were deducted, and all non-AI tools continue working normally.',
      isQuotaExhausted: true,
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      code: 'AI_KEY_INVALID',
      message: 'AI processing is temporarily unavailable due to server configuration. No credits were deducted.',
      isQuotaExhausted: false,
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'The AI service could not complete this request right now. No credits were deducted. Please try again shortly.',
    isQuotaExhausted: false,
  };
}

function buildPrompt(
  task: AiTaskId,
  text: string,
  opts: { question?: string; jobDescription?: string; targetLanguage?: string; textB?: string; history?: Array<{ role: 'user' | 'assistant'; text: string }> }
): { systemInstruction: string; prompt: string } {
  const maxWords = quota.config.maxOutputInstructionWords;
  let systemInstruction = `You are a precise document assistant inside FileSaathi. Keep responses focused and under roughly ${maxWords} words unless the input demands a concise structured list. Never fabricate facts, dates, fees, or eligibility rules not present in the provided text. Clearly distinguish between information explicitly stated in the source text and your suggestions or interpretations.`;
  let prompt = '';

  switch (task) {
    case 'summarize':
      prompt = `Summarize the following document clearly and concisely.\n\nStructure your response with these plain headings:\n- Brief Overview (2–3 sentences)\n- Key Points Found in Document\n- Important Dates, Numbers, or Requirements (only if explicitly present)\n- Limitations / Notes (mention anything unclear or missing)\n\nDOCUMENT TEXT:\n"""\n${text}\n"""`;
      break;

    case 'chat': {
      const historyBlock = (opts.history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text || '').slice(0, 1200)}`)
        .join('\n');
      prompt = `Answer the user's question strictly using the provided document text. Quote short relevant phrases when helpful. If the answer is not in the document, explicitly state that it is not found in the provided text.\n\n${historyBlock ? `PREVIOUS CONVERSATION:\n${historyBlock}\n\n` : ''}USER QUESTION: ${opts.question}\n\nDOCUMENT TEXT:\n"""\n${text}\n"""`;
      break;
    }

    case 'resume': {
      const jd = (opts.jobDescription || '').trim();
      systemInstruction = `You are a careful, practical resume reviewer. Keep responses focused and under ${maxWords} words. Never invent experience, degrees, or metrics. Clearly separate facts observed in the resume from optional improvement suggestions.`;
      prompt = `Review the following resume${jd ? ' against the provided job description' : ''}.\n\nStructure your response with:\n1. Strengths Clearly Evident in the Resume\n2. Gaps or Missing Details to Verify\n3. Practical Improvement Suggestions (actionable edits without fabricating facts)\n4. Clarity & Formatting Notes${jd ? '\n5. Keyword & Requirement Alignment (explicitly found vs not found)' : ''}\n\nRESUME TEXT:\n"""\n${text}\n"""${jd ? `\n\nJOB DESCRIPTION:\n"""\n${jd}\n"""` : ''}`;
      break;
    }

    case 'notification':
      systemInstruction = `You are a careful recruitment and admission notice analyzer. Keep responses under ${maxWords} words. Extract ONLY explicitly stated facts. If a field is not mentioned, write "Not specified in provided text". Quote short snippets as evidence and always remind the user to verify every requirement against the official notification.`;
      prompt = `Analyze the following recruitment, exam, or admission notification.\n\nProvide a clear structured breakdown:\n1. Explicitly Stated Facts (with short exact source references)\n   - Organization / Exam Name\n   - Important Dates & Deadlines\n   - Eligibility / Age / Qualification\n   - Application Fee\n   - Document / Photo / Signature Upload Specifications\n   - Selection Process / Key Rules\n2. Items Not Specified or Unclear in the Provided Text\n3. AI Interpretation / Helpful Checklist (clearly labeled as interpretation, not official rules)\n4. Verification Reminder\n\nNOTIFICATION TEXT:\n"""\n${text}\n"""`;
      break;

    case 'translate': {
      const lang = (opts.targetLanguage || 'Hindi').trim().slice(0, 40);
      prompt = `Translate the following text accurately into ${lang}. Preserve structure, numbers, dates, and formatting as closely as possible. Do not omit content or add commentary.\n\nSOURCE TEXT:\n"""\n${text}\n"""`;
      break;
    }

    case 'study-guide':
      prompt = `Create a structured, student-friendly study guide strictly from the provided source text.\n\nInclude:\n1. Core Concepts & Definitions\n2. Important Formulas, Dates, or Facts (only if present in text)\n3. Quick Revision Bullet Points\n4. 5 Practice Questions with Brief Answers grounded in the text\n\nSOURCE TEXT:\n"""\n${text}\n"""`;
      break;

    case 'quiz-flashcards':
      prompt = `Generate study flashcards and multiple-choice quiz questions strictly from the provided text.\n\nPart 1 — Flashcards (format each line strictly as "Term: concise definition" so it can be imported directly into a flashcard tool)\nPart 2 — 5 Multiple-Choice Questions with 4 options and an Answer Key referencing the source text.\n\nSOURCE TEXT:\n"""\n${text}\n"""`;
      break;

    case 'cover-letter': {
      const jd = (opts.jobDescription || '').trim();
      systemInstruction =
        'You are a concise, professional career writing assistant. Draft cover letters using ONLY facts and skills explicitly present in the provided resume/background. Leave clear [placeholders] for any missing personal details.';
      prompt = `Draft a tailored, crisp cover letter (250–350 words) using the background details below${jd ? ' and aligned to the target job description' : ''}.\n\nBACKGROUND / RESUME:\n"""\n${text}\n"""${jd ? `\n\nJOB DESCRIPTION:\n"""\n${jd}\n"""` : ''}`;
      break;
    }

    case 'rewrite':
      prompt = `Rewrite the following text so it is clearer, more concise, and professionally structured while preserving every original fact, date, and number.\n\nProvide:\n1. Improved Version\n2. Brief Summary of Edits Made\n\nTEXT:\n"""\n${text}\n"""`;
      break;

    case 'grammar':
      prompt = `Proofread the following text for grammar, spelling, punctuation, and clarity.\n\nProvide:\n1. Corrected Text\n2. Key Corrections Made (bullet list)\n\nTEXT:\n"""\n${text}\n"""`;
      break;

    case 'meeting-notes':
      prompt = `Turn the following meeting transcript or rough notes into clean, structured meeting minutes.\n\nInclude:\n1. Meeting Summary\n2. Key Decisions Made\n3. Action Items (with owner and deadline only if explicitly mentioned)\n4. Open Questions / Follow-Ups\n\nNOTES:\n"""\n${text}\n"""`;
      break;

    case 'doc-compare':
      prompt = `Compare Document A and Document B carefully.\n\nStructure your response with:\n1. Key Additions or Changes in Document B\n2. Removed or Altered Details from Document A\n3. Numeric, Date, or Policy Differences (quote exact values)\n4. Overall Summary of Impact\n\nDOCUMENT A:\n"""\n${text}\n"""\n\nDOCUMENT B:\n"""\n${opts.textB || ''}\n"""`;
      break;

    case 'table-extract':
      prompt = `Extract all tabular, structured, or list-like data from the following text into clean CSV format inside a single plain block, followed by a brief note listing any ambiguous fields.\n\nSOURCE TEXT:\n"""\n${text}\n"""`;
      break;
  }

  return { systemInstruction, prompt };
}

function getSafeTaskPolicySummary() {
  return Object.fromEntries(
    Object.entries(TASK_POLICIES).map(([id, p]) => [
      id,
      {
        label: p.label,
        baseCost: p.baseCost,
        longThresholdChars: p.longThresholdChars ?? null,
        longCost: p.longCost ?? null,
        veryLongThresholdChars: p.veryLongThresholdChars ?? null,
        veryLongCost: p.veryLongCost ?? null,
        maxInputChars: p.maxInputChars,
      },
    ])
  );
}

// Health check — never exposes secrets
app.get('/api/health', (_req, res) => {
  const configured = isGeminiConfigured();
  const availability = quota.getAvailability(configured);
  res.json({
    ok: true,
    aiAvailable: availability.available,
    aiEnabled: quota.config.aiEnabled,
    model: quota.config.model,
    paidFallback: false,
  });
});

// Anonymous AI session & credit status (free read, never deducts credits)
app.get('/api/ai/status', (req, res) => {
  const ip = getClientIp(req);
  const { sessionKey, setCookieHeader, ipSessionLimitHit } = quota.getOrIssueSession(req.headers.cookie, ip);
  if (setCookieHeader) {
    res.setHeader('Set-Cookie', setCookieHeader);
  }
  const snapshot = quota.getSnapshot(sessionKey, isGeminiConfigured());
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    ...snapshot,
    ipSessionLimitHit,
    policies: getSafeTaskPolicySummary(),
  });
});

// Consent-gated, credit-controlled AI processing endpoint (never charges for validation or upstream errors)
app.post('/api/ai/process', async (req, res) => {
  if (!isSameOriginOrCustomHeader(req)) {
    return res.status(403).json({ code: 'CSRF_REJECTED', error: 'Cross-origin AI request rejected.' });
  }

  const ip = getClientIp(req);
  const { sessionKey, setCookieHeader, ipSessionLimitHit } = quota.getOrIssueSession(req.headers.cookie, ip);
  if (setCookieHeader) {
    res.setHeader('Set-Cookie', setCookieHeader);
  }

  // Short-circuit immediately when AI is temporarily disabled — zero credit deduction, zero Gemini calls.
  if (!quota.config.aiEnabled) {
    return res.status(503).json({
      code: 'AI_DISABLED',
      error: 'AI features are temporarily unavailable and will return in a future update.',
      credits: quota.getSnapshot(sessionKey, isGeminiConfigured()),
    });
  }

  // 1. Validate request payload strictly BEFORE reserving or deducting any credits
  const body = (req.body || {}) as {
    task?: unknown;
    text?: unknown;
    question?: unknown;
    targetLanguage?: unknown;
    jobDescription?: unknown;
    textB?: unknown;
    history?: unknown;
    consentAccepted?: unknown;
    requestId?: unknown;
  };

  if (body.consentAccepted !== true) {
    return res.status(400).json({
      code: 'CONSENT_REQUIRED',
      error: 'Cloud processing consent is required before sending text to the AI service.',
    });
  }

  const taskRaw = typeof body.task === 'string' ? body.task.trim() : '';
  if (!isValidAiTask(taskRaw)) {
    return res.status(400).json({ code: 'INVALID_TASK', error: 'Unsupported AI task requested.' });
  }

  const policy = TASK_POLICIES[taskRaw];
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const textB = typeof body.textB === 'string' ? body.textB.trim() : '';
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.trim() : '';
  const targetLanguage = typeof body.targetLanguage === 'string' ? body.targetLanguage.trim() : 'Hindi';
  const requestId = typeof body.requestId === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(body.requestId)
    ? body.requestId
    : '';

  if (!text) {
    return res.status(400).json({ code: 'EMPTY_INPUT', error: 'Please provide document text before running AI analysis.' });
  }
  if (taskRaw === 'chat' && !question) {
    return res.status(400).json({ code: 'QUESTION_REQUIRED', error: 'Please enter a question about the document.' });
  }
  if (taskRaw === 'doc-compare' && !textB) {
    return res.status(400).json({ code: 'SECOND_DOC_REQUIRED', error: 'Please provide Document B text to compare.' });
  }

  const totalChars =
    text.length +
    (taskRaw === 'doc-compare' ? textB.length : 0) +
    (taskRaw === 'resume' || taskRaw === 'cover-letter' ? jobDescription.length : 0) +
    (taskRaw === 'chat' ? question.length : 0);

  if (totalChars > policy.maxInputChars) {
    return res.status(400).json({
      code: 'INPUT_TOO_LARGE',
      error: `Input exceeds this tool’s ${policy.maxInputChars.toLocaleString()}-character limit (${totalChars.toLocaleString()} provided). Select fewer pages or a shorter excerpt. No credits were deducted.`,
    });
  }

  if (ipSessionLimitHit) {
    return res.status(429).json({
      code: 'IP_SESSION_CAP',
      error: 'Too many new anonymous AI sessions have been created from this network today. Please return to your existing browser session or try again tomorrow. All non-AI tools remain free.',
      credits: quota.getSnapshot(sessionKey, isGeminiConfigured()),
    });
  }

  // 2. Duplicate request / idempotency protection (returns cached response without double-charging)
  if (requestId) {
    const cached = quota.getCachedIdempotentResult(sessionKey, requestId);
    if (cached) {
      return res.json({
        result: cached.result,
        costCharged: cached.costCharged,
        duplicateReplayed: true,
        credits: quota.getSnapshot(sessionKey, isGeminiConfigured()),
      });
    }
  }

  // 3. Per-minute IP rate limit (before touching credits)
  if (!quota.checkIpRpm(ip)) {
    return res.status(429).json({
      code: 'RATE_LIMITED',
      error: 'Too many AI requests in a short period. Please wait a minute before trying again. No credits were deducted.',
    });
  }

  const ai = getGeminiClient();
  const cost = calculateTaskCost(taskRaw, totalChars);

  // 4. Atomic credit & global quota reservation
  const reserved = quota.tryReserve({
    sessionKey,
    requestId,
    cost,
    inputChars: totalChars,
    geminiKeyConfigured: Boolean(ai),
  });

  if (!reserved.ok) {
    return res.status(reserved.status).json({
      code: reserved.code,
      error: reserved.error,
      credits: quota.getSnapshot(sessionKey, Boolean(ai)),
    });
  }

  const { reservation } = reserved;

  try {
    const safeHistory = Array.isArray(body.history)
      ? body.history
          .filter((m): m is { role: 'user' | 'assistant'; text: string } =>
            Boolean(m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
          )
          .slice(-6)
      : [];

    const { systemInstruction, prompt } = buildPrompt(taskRaw, text, {
      question,
      jobDescription,
      targetLanguage,
      textB,
      history: safeHistory,
    });

    // Enforce strict server-side timeout so stuck calls release locks & refund credits
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('AI_REQUEST_TIMEOUT')), quota.config.requestTimeoutMs);
      timer.unref?.();
    });

    const interactionPromise = ai!.interactions.create({
      model: quota.config.model, // Locked free-tier model; never falls back to paid models
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: policy.thinkingLevel },
      store: false,
    });

    const interaction = await Promise.race([interactionPromise, timeoutPromise]);
    const output = interaction.output_text || '';
    if (!output.trim()) {
      quota.refundReservation(reservation);
      return res.status(502).json({
        code: 'EMPTY_AI_RESPONSE',
        error: 'The AI service returned an empty response. Your credits have been refunded.',
        credits: quota.getSnapshot(sessionKey, true),
      });
    }

    quota.commitReservation(reservation);
    const snapshot = quota.getSnapshot(sessionKey, true);
    if (requestId) {
      quota.saveIdempotentResult(sessionKey, requestId, output, cost, snapshot.balance);
    }

    return res.json({
      result: output,
      costCharged: cost,
      credits: snapshot,
    });
  } catch (err) {
    const mapped = mapUpstreamError(err);
    if (mapped.isQuotaExhausted) {
      quota.markUpstreamQuotaExhausted();
    }
    quota.refundReservation(reservation, { keepGlobalRequestCount: false });
    return res.status(mapped.status).json({
      code: mapped.code,
      error: mapped.message,
      credits: quota.getSnapshot(sessionKey, isGeminiConfigured()),
    });
  }
});

// Flush quota state cleanly on shutdown
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    quota.persistNow();
    process.exit(0);
  });
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FileSaathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FileSaathi server:', err);
  process.exit(1);
});
