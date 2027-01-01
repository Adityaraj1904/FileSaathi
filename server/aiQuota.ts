import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type AiTaskId =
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

export interface TaskPolicy {
  label: string;
  baseCost: number;
  longThresholdChars?: number;
  longCost?: number;
  veryLongThresholdChars?: number;
  veryLongCost?: number;
  maxInputChars: number;
  thinkingLevel: 'low' | 'medium';
}

export const TASK_POLICIES: Record<AiTaskId, TaskPolicy> = {
  chat: {
    label: 'Document Q&A',
    baseCost: 1,
    longThresholdChars: 30_000,
    longCost: 2,
    veryLongThresholdChars: 60_000,
    veryLongCost: 3,
    maxInputChars: 100_000,
    thinkingLevel: 'low',
  },
  grammar: {
    label: 'Grammar Correction',
    baseCost: 1,
    maxInputChars: 20_000,
    thinkingLevel: 'low',
  },
  rewrite: {
    label: 'Text Rewriting',
    baseCost: 1,
    maxInputChars: 20_000,
    thinkingLevel: 'low',
  },
  translate: {
    label: 'Translation',
    baseCost: 1,
    longThresholdChars: 15_000,
    longCost: 2,
    maxInputChars: 30_000,
    thinkingLevel: 'low',
  },
  summarize: {
    label: 'PDF / Text Summarization',
    baseCost: 2,
    longThresholdChars: 60_000,
    longCost: 3,
    veryLongThresholdChars: 85_000,
    veryLongCost: 4,
    maxInputChars: 100_000,
    thinkingLevel: 'medium',
  },
  resume: {
    label: 'Resume Analysis',
    baseCost: 2,
    longThresholdChars: 35_000,
    longCost: 3,
    maxInputChars: 50_000,
    thinkingLevel: 'medium',
  },
  'study-guide': {
    label: 'Study Guide Generation',
    baseCost: 2,
    longThresholdChars: 55_000,
    longCost: 3,
    maxInputChars: 85_000,
    thinkingLevel: 'medium',
  },
  'quiz-flashcards': {
    label: 'Quiz & Flashcards Generation',
    baseCost: 2,
    longThresholdChars: 55_000,
    longCost: 3,
    maxInputChars: 85_000,
    thinkingLevel: 'medium',
  },
  'cover-letter': {
    label: 'Cover Letter Draft',
    baseCost: 2,
    maxInputChars: 45_000,
    thinkingLevel: 'medium',
  },
  'meeting-notes': {
    label: 'Meeting Minutes',
    baseCost: 2,
    maxInputChars: 60_000,
    thinkingLevel: 'low',
  },
  'table-extract': {
    label: 'Table to CSV Extraction',
    baseCost: 2,
    maxInputChars: 60_000,
    thinkingLevel: 'low',
  },
  notification: {
    label: 'Recruitment Notice Analysis',
    baseCost: 3,
    longThresholdChars: 65_000,
    longCost: 4,
    maxInputChars: 100_000,
    thinkingLevel: 'medium',
  },
  'doc-compare': {
    label: 'Document Version Comparison',
    baseCost: 3,
    longThresholdChars: 65_000,
    longCost: 4,
    maxInputChars: 100_000,
    thinkingLevel: 'medium',
  },
};

export interface QuotaConfig {
  aiEnabled: boolean;
  model: string;
  initialCredits: number;
  dailyRefill: number;
  maxCredits: number;
  globalDailyRequestLimit: number;
  globalDailyInputCharLimit: number;
  sessionDailyRequestLimit: number;
  sessionDailyCreditLimit: number;
  rpmLimitPerIp: number;
  maxConcurrentRequests: number;
  maxNewSessionsPerIpPerDay: number;
  requestTimeoutMs: number;
  maxOutputInstructionWords: number;
  stateFile: string;
}

function readInt(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(raw)));
}

export function loadQuotaConfig(): QuotaConfig {
  const modelRaw = (process.env.AI_MODEL || 'gemini-helium').trim();
  // Lock strictly to free-tier text models — never allow accidental paid model fallback.
  const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
  const model = ALLOWED_MODELS.has(modelRaw) ? modelRaw : 'gemini-helium';

  return {
    aiEnabled: (process.env.AI_ENABLED || 'false').trim().toLowerCase() === 'true',
    model,
    initialCredits: readInt('AI_INITIAL_CREDITS', 10, 1, 50),
    dailyRefill: readInt('AI_DAILY_REFILL', 2, 0, 20),
    maxCredits: readInt('AI_MAX_CREDITS', 10, 1, 50),
    globalDailyRequestLimit: readInt('AI_GLOBAL_DAILY_REQUEST_LIMIT', 100, 1, 10_000),
    globalDailyInputCharLimit: readInt('AI_GLOBAL_DAILY_INPUT_CHAR_LIMIT', 1_500_000, 10_000, 50_000_000),
    sessionDailyRequestLimit: readInt('AI_SESSION_DAILY_REQUEST_LIMIT', 20, 1, 200),
    sessionDailyCreditLimit: readInt('AI_SESSION_DAILY_CREDIT_LIMIT', 10, 1, 50),
    rpmLimitPerIp: readInt('AI_RPM_LIMIT_PER_IP', 10, 1, 120),
    maxConcurrentRequests: readInt('AI_MAX_CONCURRENT_REQUESTS', 3, 1, 25),
    maxNewSessionsPerIpPerDay: readInt('AI_MAX_NEW_SESSIONS_PER_IP_PER_DAY', 6, 1, 100),
    requestTimeoutMs: readInt('AI_REQUEST_TIMEOUT_MS', 45_000, 5_000, 120_000),
    maxOutputInstructionWords: readInt('AI_MAX_OUTPUT_WORDS', 1200, 200, 4000),
    stateFile: process.env.AI_STATE_FILE || path.resolve(__dirname, '..', '.data', 'ai-quota-state.json'),
  };
}

export function isValidAiTask(task: string): task is AiTaskId {
  return Object.prototype.hasOwnProperty.call(TASK_POLICIES, task);
}

export function calculateTaskCost(task: AiTaskId, totalChars: number): number {
  const p = TASK_POLICIES[task];
  if (p.veryLongThresholdChars && p.veryLongCost && totalChars > p.veryLongThresholdChars) {
    return p.veryLongCost;
  }
  if (p.longThresholdChars && p.longCost && totalChars > p.longThresholdChars) {
    return p.longCost;
  }
  return p.baseCost;
}

export function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function diffUtcDays(fromKey: string, toKey: string): number {
  const fromMs = Date.parse(`${fromKey}T00:00:00.000Z`);
  const toMs = Date.parse(`${toKey}T00:00:00.000Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.max(0, Math.floor((toMs - fromMs) / 86_400_000));
}

export function getNextUtcRefillIso(now = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

interface SessionRecord {
  balance: number;
  lastRefillDate: string;
  usageDate: string;
  dailyRequests: number;
  dailyCreditsUsed: number;
  lastSeenAt: number;
}

interface PersistedQuotaState {
  version: 1;
  globalDate: string;
  globalDailyRequests: number;
  globalDailyInputChars: number;
  upstreamQuotaBlockedDate: string | null;
  sessions: Record<string, SessionRecord>;
  newSessionsByIpHash: Record<string, { date: string; count: number }>;
}

export interface CreditSnapshot {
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
}

export interface Reservation {
  reservationId: string;
  sessionKey: string;
  requestId: string;
  cost: number;
  inputChars: number;
  dateKey: string;
  released: boolean;
}

const SESSION_COOKIE_NAME = 'fs_sid';
const MAX_STORED_SESSIONS = 10_000;
const SESSION_TTL_MS = 90 * 86_400_000; // 90 days of inactivity cleanup

export class AiQuotaStore {
  public readonly config: QuotaConfig;
  private readonly cookieSecret: string;
  private state: PersistedQuotaState;
  private activeGlobalRequests = 0;
  private readonly activeSessionKeys = new Set<string>();
  private readonly inFlightRequestIds = new Set<string>();
  private readonly ipRpmBuckets = new Map<string, { count: number; resetAt: number }>();
  private readonly recentIdempotency = new Map<string, { expiresAt: number; result: string; costCharged: number; balanceAfter: number }>();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(config = loadQuotaConfig()) {
    this.config = config;
    const envSecret = process.env.SESSION_SECRET?.trim();
    this.cookieSecret = envSecret && envSecret.length >= 16 ? envSecret : crypto.randomBytes(32).toString('hex');
    this.state = this.loadState();
  }

  private createFreshState(): PersistedQuotaState {
    return {
      version: 1,
      globalDate: getUtcDateKey(),
      globalDailyRequests: 0,
      globalDailyInputChars: 0,
      upstreamQuotaBlockedDate: null,
      sessions: {},
      newSessionsByIpHash: {},
    };
  }

  private loadState(): PersistedQuotaState {
    try {
      if (!fs.existsSync(this.config.stateFile)) {
        return this.createFreshState();
      }
      const raw = fs.readFileSync(this.config.stateFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedQuotaState>;
      if (parsed.version !== 1 || !parsed.sessions || typeof parsed.sessions !== 'object') {
        return this.createFreshState();
      }
      return {
        version: 1,
        globalDate: typeof parsed.globalDate === 'string' ? parsed.globalDate : getUtcDateKey(),
        globalDailyRequests: Number.isFinite(parsed.globalDailyRequests) ? Math.max(0, parsed.globalDailyRequests!) : 0,
        globalDailyInputChars: Number.isFinite(parsed.globalDailyInputChars) ? Math.max(0, parsed.globalDailyInputChars!) : 0,
        upstreamQuotaBlockedDate: typeof parsed.upstreamQuotaBlockedDate === 'string' ? parsed.upstreamQuotaBlockedDate : null,
        sessions: parsed.sessions,
        newSessionsByIpHash: parsed.newSessionsByIpHash && typeof parsed.newSessionsByIpHash === 'object' ? parsed.newSessionsByIpHash : {},
      };
    } catch {
      return this.createFreshState();
    }
  }

  private schedulePersist(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, 250);
    this.saveTimer.unref?.();
  }

  public persistNow(): void {
    try {
      this.pruneOldRecords();
      const dir = path.dirname(this.config.stateFile);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.config.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.config.stateFile);
    } catch {
      // Read-only or ephemeral filesystem: continue running cleanly in memory.
    }
  }

  private pruneOldRecords(): void {
    const now = Date.now();
    const today = getUtcDateKey();
    const entries = Object.entries(this.state.sessions);
    if (entries.length > MAX_STORED_SESSIONS) {
      entries.sort((a, b) => a[1].lastSeenAt - b[1].lastSeenAt);
      const dropCount = entries.length - MAX_STORED_SESSIONS;
      for (let i = 0; i < dropCount; i++) {
        delete this.state.sessions[entries[i][0]];
      }
    }
    for (const [k, s] of Object.entries(this.state.sessions)) {
      if (now - s.lastSeenAt > SESSION_TTL_MS) {
        delete this.state.sessions[k];
      }
    }
    for (const [ipHash, rec] of Object.entries(this.state.newSessionsByIpHash)) {
      if (rec.date !== today) {
        delete this.state.newSessionsByIpHash[ipHash];
      }
    }
    for (const [k, entry] of this.recentIdempotency.entries()) {
      if (now > entry.expiresAt) {
        this.recentIdempotency.delete(k);
      }
    }
    for (const [k, bucket] of this.ipRpmBuckets.entries()) {
      if (now > bucket.resetAt) {
        this.ipRpmBuckets.delete(k);
      }
    }
  }

  private rollGlobalDayIfNeeded(today: string): void {
    if (this.state.globalDate !== today) {
      this.state.globalDate = today;
      this.state.globalDailyRequests = 0;
      this.state.globalDailyInputChars = 0;
      if (this.state.upstreamQuotaBlockedDate && this.state.upstreamQuotaBlockedDate !== today) {
        this.state.upstreamQuotaBlockedDate = null;
      }
      this.schedulePersist();
    }
  }

  private hashKey(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
  }

  private signSessionId(sessionId: string): string {
    const mac = crypto.createHmac('sha256', this.cookieSecret).update(sessionId).digest('base64url');
    return `${sessionId}.${mac}`;
  }

  private verifyCookieValue(cookieVal: string): string | null {
    const dot = cookieVal.indexOf('.');
    if (dot <= 0) return null;
    const sessionId = cookieVal.slice(0, dot);
    const sig = cookieVal.slice(dot + 1);
    if (!/^[a-f0-9]{32,64}$/.test(sessionId) || !sig) return null;
    const expected = crypto.createHmac('sha256', this.cookieSecret).update(sessionId).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? sessionId : null;
  }

  private parseCookies(cookieHeader: string | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    if (!cookieHeader) return out;
    for (const pair of cookieHeader.split(';')) {
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
    return out;
  }

  public getOrIssueSession(
    cookieHeader: string | undefined,
    ip: string
  ): { sessionKey: string; setCookieHeader: string | null; isNew: boolean; ipSessionLimitHit: boolean } {
    const cookies = this.parseCookies(cookieHeader);
    const rawCookie = cookies[SESSION_COOKIE_NAME];
    const verifiedId = rawCookie ? this.verifyCookieValue(rawCookie) : null;
    const today = getUtcDateKey();
    this.rollGlobalDayIfNeeded(today);

    if (verifiedId) {
      const sessionKey = this.hashKey(`sid:${verifiedId}`);
      if (!this.state.sessions[sessionKey]) {
        this.state.sessions[sessionKey] = {
          balance: this.config.initialCredits,
          lastRefillDate: today,
          usageDate: today,
          dailyRequests: 0,
          dailyCreditsUsed: 0,
          lastSeenAt: Date.now(),
        };
        this.schedulePersist();
      }
      this.applyRefillAndRollDay(this.state.sessions[sessionKey], today);
      return { sessionKey, setCookieHeader: null, isNew: false, ipSessionLimitHit: false };
    }

    // Track new anonymous sessions per hashed IP per UTC day to deter cookie-clearing abuse
    const ipHash = this.hashKey(`ip:${ip}:${today}`);
    const ipRec = this.state.newSessionsByIpHash[ipHash];
    const countToday = ipRec && ipRec.date === today ? ipRec.count : 0;
    if (countToday >= this.config.maxNewSessionsPerIpPerDay) {
      // Fallback: share a read-only zero-refill bucket tied to the hashed IP so we don't mint fresh 10 credits.
      const fallbackKey = this.hashKey(`ip-cap:${ip}`);
      if (!this.state.sessions[fallbackKey]) {
        this.state.sessions[fallbackKey] = {
          balance: 0,
          lastRefillDate: today,
          usageDate: today,
          dailyRequests: 0,
          dailyCreditsUsed: 0,
          lastSeenAt: Date.now(),
        };
      }
      return { sessionKey: fallbackKey, setCookieHeader: null, isNew: false, ipSessionLimitHit: true };
    }

    this.state.newSessionsByIpHash[ipHash] = { date: today, count: countToday + 1 };
    const newId = crypto.randomBytes(24).toString('hex');
    const sessionKey = this.hashKey(`sid:${newId}`);
    this.state.sessions[sessionKey] = {
      balance: this.config.initialCredits,
      lastRefillDate: today,
      usageDate: today,
      dailyRequests: 0,
      dailyCreditsUsed: 0,
      lastSeenAt: Date.now(),
    };
    this.schedulePersist();

    const signed = this.signSessionId(newId);
    const setCookieHeader = `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=None; Partitioned`;
    return { sessionKey, setCookieHeader, isNew: true, ipSessionLimitHit: false };
  }

  private applyRefillAndRollDay(session: SessionRecord, today: string): void {
    const daysElapsed = diffUtcDays(session.lastRefillDate, today);
    let dirty = false;
    if (daysElapsed > 0) {
      session.balance = Math.min(this.config.maxCredits, session.balance + daysElapsed * this.config.dailyRefill);
      session.lastRefillDate = today;
      dirty = true;
    }
    if (session.usageDate !== today) {
      session.usageDate = today;
      session.dailyRequests = 0;
      session.dailyCreditsUsed = 0;
      dirty = true;
    }
    session.lastSeenAt = Date.now();
    if (dirty) this.schedulePersist();
  }

  public getAvailability(geminiKeyConfigured: boolean): { available: boolean; reason: string | null } {
    const today = getUtcDateKey();
    this.rollGlobalDayIfNeeded(today);
    if (!this.config.aiEnabled) {
      return { available: false, reason: 'AI features are temporarily unavailable and will return in a future update.' };
    }
    if (!geminiKeyConfigured) {
      return { available: false, reason: 'Optional AI processing is not configured on this server yet. All non-AI tools remain fully available.' };
    }
    if (this.state.upstreamQuotaBlockedDate === today) {
      return { available: false, reason: 'The free daily AI quota has been reached for today. AI features will reopen tomorrow. All non-AI tools continue working normally.' };
    }
    if (this.state.globalDailyRequests >= this.config.globalDailyRequestLimit) {
      return { available: false, reason: 'The daily global AI request limit has been reached. Please try again tomorrow. All non-AI tools remain free and available.' };
    }
    if (this.state.globalDailyInputChars >= this.config.globalDailyInputCharLimit) {
      return { available: false, reason: 'The daily global AI processing capacity has been reached. Please try again tomorrow. All non-AI tools remain available.' };
    }
    return { available: true, reason: null };
  }

  public getSnapshot(sessionKey: string, geminiKeyConfigured: boolean): CreditSnapshot {
    const today = getUtcDateKey();
    this.rollGlobalDayIfNeeded(today);
    const session = this.state.sessions[sessionKey];
    if (session) this.applyRefillAndRollDay(session, today);

    const balance = session ? session.balance : this.config.initialCredits;
    const dailyReqs = session ? session.dailyRequests : 0;
    const dailyCreditsUsed = session ? session.dailyCreditsUsed : 0;
    const availability = this.getAvailability(geminiKeyConfigured);

    return {
      balance,
      maxCredits: this.config.maxCredits,
      dailyRefill: this.config.dailyRefill,
      nextRefillAt: getNextUtcRefillIso(),
      sessionDailyRequestsRemaining: Math.max(0, this.config.sessionDailyRequestLimit - dailyReqs),
      sessionDailyCreditsRemaining: Math.max(0, this.config.sessionDailyCreditLimit - dailyCreditsUsed),
      aiAvailable: availability.available,
      availabilityReason: availability.reason,
      model: this.config.model,
      globalRemainingRequests: Math.max(0, this.config.globalDailyRequestLimit - this.state.globalDailyRequests),
    };
  }

  public checkIpRpm(ip: string): boolean {
    const key = this.hashKey(`rpm:${ip}`);
    const now = Date.now();
    const bucket = this.ipRpmBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      this.ipRpmBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (bucket.count >= this.config.rpmLimitPerIp) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  public getCachedIdempotentResult(sessionKey: string, requestId: string) {
    if (!requestId) return null;
    const key = `${sessionKey}:${requestId}`;
    const entry = this.recentIdempotency.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.recentIdempotency.delete(key);
      return null;
    }
    return entry;
  }

  public saveIdempotentResult(sessionKey: string, requestId: string, result: string, costCharged: number, balanceAfter: number): void {
    if (!requestId) return;
    this.recentIdempotency.set(`${sessionKey}:${requestId}`, {
      expiresAt: Date.now() + 120_000, // 2-minute duplicate protection in memory only
      result,
      costCharged,
      balanceAfter,
    });
  }

  public tryReserve(params: {
    sessionKey: string;
    requestId: string;
    cost: number;
    inputChars: number;
    geminiKeyConfigured: boolean;
  }): { ok: true; reservation: Reservation } | { ok: false; status: number; code: string; error: string } {
    const { sessionKey, requestId, cost, inputChars, geminiKeyConfigured } = params;
    const today = getUtcDateKey();
    this.rollGlobalDayIfNeeded(today);

    const availability = this.getAvailability(geminiKeyConfigured);
    if (!availability.available) {
      return { ok: false, status: 503, code: 'AI_UNAVAILABLE', error: availability.reason || 'AI features are temporarily unavailable.' };
    }

    const idemKey = requestId ? `${sessionKey}:${requestId}` : '';
    if (idemKey && this.inFlightRequestIds.has(idemKey)) {
      return { ok: false, status: 409, code: 'DUPLICATE_IN_FLIGHT', error: 'This AI request is already processing. Please wait for it to finish.' };
    }

    if (this.activeSessionKeys.has(sessionKey)) {
      return { ok: false, status: 409, code: 'CONCURRENT_SESSION_REQUEST', error: 'Another AI request is currently running in your session. Please wait a moment.' };
    }

    if (this.activeGlobalRequests >= this.config.maxConcurrentRequests) {
      return { ok: false, status: 503, code: 'BUSY', error: 'AI service is handling maximum simultaneous requests right now. Please try again in a few seconds.' };
    }

    if (this.state.globalDailyInputChars + inputChars > this.config.globalDailyInputCharLimit) {
      return { ok: false, status: 503, code: 'GLOBAL_CHAR_LIMIT', error: 'Daily global AI processing capacity has been reached. Try a shorter excerpt or try again tomorrow.' };
    }

    const session = this.state.sessions[sessionKey];
    if (!session) {
      return { ok: false, status: 400, code: 'SESSION_MISSING', error: 'Could not initialize anonymous AI session. Please reload and try again.' };
    }
    this.applyRefillAndRollDay(session, today);

    if (session.dailyRequests >= this.config.sessionDailyRequestLimit) {
      return { ok: false, status: 429, code: 'SESSION_DAILY_REQ_LIMIT', error: 'You have reached today’s maximum AI request limit. Your credits carry forward and all non-AI tools stay free.' };
    }
    if (session.dailyCreditsUsed + cost > this.config.sessionDailyCreditLimit) {
      return { ok: false, status: 429, code: 'SESSION_DAILY_CREDIT_LIMIT', error: `This task needs ${cost} credit(s), which exceeds today’s session credit spending limit (${this.config.sessionDailyCreditLimit}).` };
    }
    if (session.balance < cost) {
      return {
        ok: false,
        status: 402,
        code: 'INSUFFICIENT_CREDITS',
        error: `This task requires ${cost} AI credit${cost === 1 ? '' : 's'}, and you currently have ${session.balance}. You receive +${this.config.dailyRefill} credits daily (max ${this.config.maxCredits}). All non-AI tools remain free.`,
      };
    }

    // Atomic in-process reservation (single-threaded JS event loop between checks & mutations)
    session.balance -= cost;
    session.dailyRequests += 1;
    session.dailyCreditsUsed += cost;
    session.lastSeenAt = Date.now();
    this.state.globalDailyRequests += 1;
    this.state.globalDailyInputChars += inputChars;
    this.activeGlobalRequests += 1;
    this.activeSessionKeys.add(sessionKey);
    if (idemKey) this.inFlightRequestIds.add(idemKey);
    this.schedulePersist();

    return {
      ok: true,
      reservation: {
        reservationId: crypto.randomUUID(),
        sessionKey,
        requestId,
        cost,
        inputChars,
        dateKey: today,
        released: false,
      },
    };
  }

  public commitReservation(reservation: Reservation): void {
    if (reservation.released) return;
    reservation.released = true;
    this.activeGlobalRequests = Math.max(0, this.activeGlobalRequests - 1);
    this.activeSessionKeys.delete(reservation.sessionKey);
    if (reservation.requestId) this.inFlightRequestIds.delete(`${reservation.sessionKey}:${reservation.requestId}`);
    this.schedulePersist();
  }

  public refundReservation(reservation: Reservation, options?: { keepGlobalRequestCount?: boolean }): void {
    if (reservation.released) return;
    reservation.released = true;
    const session = this.state.sessions[reservation.sessionKey];
    if (session) {
      session.balance = Math.min(this.config.maxCredits, session.balance + reservation.cost);
      if (session.usageDate === reservation.dateKey) {
        session.dailyRequests = Math.max(0, session.dailyRequests - 1);
        session.dailyCreditsUsed = Math.max(0, session.dailyCreditsUsed - reservation.cost);
      }
      session.lastSeenAt = Date.now();
    }
    if (!options?.keepGlobalRequestCount && this.state.globalDate === reservation.dateKey) {
      this.state.globalDailyRequests = Math.max(0, this.state.globalDailyRequests - 1);
      this.state.globalDailyInputChars = Math.max(0, this.state.globalDailyInputChars - reservation.inputChars);
    }
    this.activeGlobalRequests = Math.max(0, this.activeGlobalRequests - 1);
    this.activeSessionKeys.delete(reservation.sessionKey);
    if (reservation.requestId) this.inFlightRequestIds.delete(`${reservation.sessionKey}:${reservation.requestId}`);
    this.schedulePersist();
  }

  public markUpstreamQuotaExhausted(): void {
    this.state.upstreamQuotaBlockedDate = getUtcDateKey();
    this.schedulePersist();
  }
}
