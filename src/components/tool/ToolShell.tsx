import { ArrowRight, ChevronRight, Cloud, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { getCategoryById, getToolById } from '../../data/toolsRegistry';
import type { AppRoute, ToolDefinition } from '../../types/tools';
import { ToolIcon } from '../ui/ToolIcon';

interface ToolShellProps {
  tool: ToolDefinition;
  onNavigate: (route: AppRoute) => void;
  children: ReactNode;
}

export function ToolShell({ tool, onNavigate, children }: ToolShellProps) {
  const category = getCategoryById(tool.category);
  const related = tool.relatedIds
    .map((id) => getToolById(id))
    .filter((t): t is ToolDefinition => Boolean(t));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-6 no-print">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        {category && (
          <>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'category', category: category.id })}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {category.name}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </>
        )}
        <span className="text-slate-900 dark:text-slate-200 font-medium">{tool.name}</span>
      </nav>

      {/* Tool Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800 mb-8">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
              <ToolIcon name={tool.iconName} className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tool.name}
            </h1>
          </div>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {tool.description}
          </p>
        </div>

        {/* Quiet unboxed processing indicator */}
        <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
          {tool.processing === 'local' ? (
            <>
              <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="text-emerald-800 dark:text-emerald-300">Local Processing</span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="text-slate-500 dark:text-slate-400">Stays on your device</span>
            </>
          ) : (
            <>
              <Cloud className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span className="text-amber-800 dark:text-amber-300">Optional AI Processing</span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="text-slate-500 dark:text-slate-400">Consent required</span>
            </>
          )}
        </div>
      </div>

      {/* Main Working Surface */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-7">
        {children}
      </div>

      {/* Instructions & Privacy */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 no-print">
        <div className="md:col-span-7">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            How to use {tool.name}
          </h2>
          <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-400 list-decimal list-inside leading-relaxed">
            {tool.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="md:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            Privacy & formats
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {tool.processing === 'local'
              ? 'Your files are processed entirely inside your browser using local JavaScript and Web APIs. FileSaathi does not upload your files to any server for this tool, and processed outputs carry no watermarks.'
              : 'PDF text extraction happens locally in your browser first. Only when you explicitly check the consent box and submit will the selected text be sent over HTTPS to our backend AI service for processing. Requests are not stored for training or kept in a personal account.'}
          </p>
          {tool.acceptedFormats && (
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-3">
              Supported input: {tool.acceptedFormats}
            </p>
          )}
        </div>
      </div>

      {/* Related Tools */}
      {related.length > 0 && (
        <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 no-print">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
            Related tools
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate({ page: 'tool', toolId: item.id })}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 text-left transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <ToolIcon name={item.iconName} className="w-4 h-4 text-slate-600 dark:text-slate-400 group-hover:text-blue-700 dark:group-hover:text-blue-400" />
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-blue-600" />
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.shortName}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                  {item.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
