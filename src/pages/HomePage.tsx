import { ArrowRight, ChevronDown, Clock, Info, Lock, Search, Shield, Sparkles, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  TOOLS,
  getPopularTools,
  getToolById,
  getToolsByCategory,
  searchTools,
} from '../data/toolsRegistry';
import type { AppRoute, ToolCategoryId, ToolDefinition } from '../types/tools';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  recentIds: string[];
}

const HERO_SHORTCUTS = [
  { id: 'merge-pdf', label: 'Merge PDF' },
  { id: 'compress-pdf', label: 'Compress PDF' },
  { id: 'image-compressor', label: 'Compress Image' },
  { id: 'signature-resizer', label: 'Signature Resizer' },
  { id: 'passport-photo-maker', label: 'Passport Photo' },
  { id: 'cgpa-sgpa-calculator', label: 'CGPA Calculator' },
];

const HOME_FAQS = [
  {
    q: 'Are FileSaathi tools free to use without an account?',
    a: 'Yes. Every implemented tool on FileSaathi opens immediately with no registration, no mandatory login, and no watermarks added to your downloaded files.',
  },
  {
    q: 'Do my files get uploaded to a server?',
    a: 'No for the 131 core PDF, image, application form, student, and converter tools—all of those process locally inside your browser using JavaScript and Web APIs. Only the 13 tools clearly marked "Optional AI" send extracted text to FileSaathi’s server for processing, only after you check the explicit consent box, using anonymous daily AI credits (no account required).',
  },
  {
    q: 'Do you certify that a passport photo or signature meets an official recruitment rule?',
    a: 'No. Every portal updates its specifications periodically. FileSaathi gives you exact pixel dimension, background, and KB-limit controls plus a validator that checks files against the rules you enter. Always confirm the latest instructions on the official portal notice.',
  },
  {
    q: 'Why does the browser warn about large files?',
    a: 'Because local processing uses your device memory (RAM). Keeping uploads modest ensures FileSaathi remains responsive on ordinary laptops and smartphones without crashing your browser tab.',
  },
];

export function HomePage({ onNavigate, recentIds }: HomePageProps) {
  const [heroQuery, setHeroQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [aiDisabled, setAiDisabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && data.aiEnabled === false) {
          setAiDisabled(true);
        }
      })
      .catch(() => {
        if (active) setAiDisabled(false);
      });
    return () => { active = false; };
  }, []);

  const popular = useMemo(() => getPopularTools(), []);
  const liveMatches = useMemo(() => (heroQuery.trim() ? searchTools(heroQuery).slice(0, 8) : []), [heroQuery]);
  const recentTools = useMemo(
    () => recentIds.map((id) => getToolById(id)).filter((t): t is ToolDefinition => Boolean(t)),
    [recentIds]
  );

  const sections: Array<{ id: ToolCategoryId; title: string; subtitle: string; limit: number }> = [
    {
      id: 'pdf',
      title: 'PDF Tools',
      subtitle: 'Merge, split, rotate, reorder, compress, number, watermark, and convert PDF files locally.',
      limit: 6,
    },
    {
      id: 'image',
      title: 'Image Tools',
      subtitle: 'Compress, resize, crop, convert formats, clean backgrounds, and inspect image metadata.',
      limit: 6,
    },
    {
      id: 'application',
      title: 'Photo, Signature & Application Tools',
      subtitle: 'Prepare passport photos, printable sheets, signatures, thumb impressions, and exact KB uploads.',
      limit: 6,
    },
    {
      id: 'student',
      title: 'Student Essentials & Utilities',
      subtitle: 'Text counters, marks percentages, CGPA/SGPA, attendance, QR codes, DPI converters, and calculators.',
      limit: 6,
    },
    {
      id: 'converter',
      title: 'File Converters & Inspectors',
      subtitle: 'Structured JSON/CSV conversion and true binary file signature detection.',
      limit: 3,
    },
    {
      id: 'ai',
      title: 'AI Document Tools',
      subtitle: 'Optional cloud-assisted summarization, Q&A, resume review, and notice extraction with consent.',
      limit: 4,
    },
  ];

  return (
    <div className="space-y-20 pb-8">
      {/* Hero Section */}
      <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F19]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
              Every File. Every Task. One Place.
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
              Everything You Need to Work With Files.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mx-auto">
              Convert, compress, edit, organise, and prepare documents with reliable online tools.
              Simple to use, free to access, no forced sign-ups, and no watermarks.
            </p>

            {/* Primary Search Field */}
            <div className="relative max-w-2xl mx-auto pt-2 text-left">
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && liveMatches.length > 0) {
                      onNavigate({ page: 'tool', toolId: liveMatches[0].id });
                    }
                  }}
                  placeholder="What do you want to do today?"
                  aria-label="Search FileSaathi tools"
                  className="w-full h-13 pl-12 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {heroQuery.trim() && (
                <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-20 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {liveMatches.length === 0 ? (
                    <div className="px-4 py-6 text-center text-sm text-slate-500">
                      No tools matched &ldquo;{heroQuery}&rdquo;. Try &ldquo;merge PDF&rdquo;, &ldquo;signature&rdquo;, or &ldquo;percentage&rdquo;.
                    </div>
                  ) : (
                    liveMatches.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => onNavigate({ page: 'tool', toolId: tool.id })}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ToolIcon name={tool.iconName} className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{tool.name}</div>
                            <div className="text-xs text-slate-500 truncate">{tool.description}</div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Popular Tool Shortcuts */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm">
              <span className="text-slate-500 dark:text-slate-400">Popular:</span>
              {HERO_SHORTCUTS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'tool', toolId: sc.id })}
                  className="font-medium text-slate-700 dark:text-slate-300 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-4 hover:text-blue-700 dark:hover:text-blue-400 hover:decoration-blue-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grounded Platform Overview Row */}
          <div className="max-w-4xl mx-auto mt-14 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
            <div>
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{TOOLS.length}</div>
              <div className="text-xs text-slate-500 mt-0.5">Working tools ready</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{CATEGORIES.length}</div>
              <div className="text-xs text-slate-500 mt-0.5">Organized categories</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {TOOLS.filter((t) => t.processing === 'local').length}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Local-only browser tools</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white">0</div>
              <div className="text-xs text-slate-500 mt-0.5">Accounts or watermarks</div>
            </div>
          </div>
        </div>
      </section>

      {/* Recently Used Tools (if any in localStorage) */}
      {recentTools.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 mb-5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              Recently used on this device
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={(id) => onNavigate({ page: 'tool', toolId: id })} />
            ))}
          </div>
        </section>
      )}

      {/* Popular Tools */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Popular Tools
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Most frequently needed utilities for files, college work, and online applications.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'all-tools' })}
            className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all tools <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {popular.slice(0, 8).map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpen={(id) => onNavigate({ page: 'tool', toolId: id })} />
          ))}
        </div>
      </section>

      {/* Category Sections */}
      {sections.map((sec) => {
        const list = getToolsByCategory(sec.id).slice(0, sec.limit);
        const totalInCat = getToolsByCategory(sec.id).length;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {sec.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                  {sec.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'category', category: sec.id })}
                className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all ({totalInCat}) <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {sec.id === 'ai' && aiDisabled && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200"
              >
                <Info className="w-4 h-4 mt-0.5 shrink-0" />
                <span>AI features are temporarily unavailable and will return in a future update.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((tool) => (
                <ToolCard key={tool.id} tool={tool} onOpen={(id) => onNavigate({ page: 'tool', toolId: id })} />
              ))}
            </div>
          </section>
        );
      })}

      {/* Why Choose FileSaathi */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-t border-slate-200 dark:border-slate-800 pt-14">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built for practical everyday work
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2">
              Designed to replace fragmented, cluttered utility websites with a calm, dependable workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-2">
              <Lock className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Privacy by architecture</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                PDFs, images, signatures, and calculators run directly inside your browser without uploading your files.
              </p>
            </div>
            <div className="space-y-2">
              <Zap className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">No account friction</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Open a tool, drop your file, check the real result, and download immediately with zero watermarks.
              </p>
            </div>
            <div className="space-y-2">
              <Shield className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Honest validations</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                See real byte sizes, exact dimensions, compression trade-offs, and clear errors when a target cannot be reached.
              </p>
            </div>
            <div className="space-y-2">
              <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Consent-gated AI</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Cloud AI document tools are clearly labeled and require explicit permission before any text leaves your device.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy Summary Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Transparent privacy & security
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every tool displays its processing mode clearly: <strong>Local Processing</strong> stays entirely
              in your browser, while <strong>Optional AI Processing</strong> extracts PDF text locally first and
              only transmits text after you opt in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'info', slug: 'privacy' })}
            className="h-10 px-5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Read Privacy Policy
          </button>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-center mb-8">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
          {HOME_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full py-4 flex items-center justify-between gap-4 text-left font-medium text-slate-900 dark:text-white cursor-pointer"
                >
                  <span className="text-sm sm:text-base">{item.q}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed pr-8">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
