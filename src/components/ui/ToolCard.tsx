import { ArrowRight } from 'lucide-react';
import { getCategoryById } from '../../data/toolsRegistry';
import type { ToolDefinition } from '../../types/tools';
import { ToolIcon } from './ToolIcon';

interface ToolCardProps {
  tool: ToolDefinition;
  onOpen: (toolId: string) => void;
}

export function ToolCard({ tool, onOpen }: ToolCardProps) {
  const category = getCategoryById(tool.category);

  return (
    <button
      type="button"
      onClick={() => onOpen(tool.id)}
      className="group w-full h-full text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 transition-colors flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-blue-400 group-hover:border-blue-200 dark:group-hover:border-blue-900 transition-colors shrink-0">
            <ToolIcon name={tool.iconName} className="w-5 h-5" />
          </div>
          <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5 shrink-0 mt-1" />
        </div>

        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-snug">
          {tool.name}
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mt-1.5 line-clamp-2">
          {tool.description}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>{category?.shortName}</span>
        <span aria-hidden="true">·</span>
        <span className={tool.processing === 'local' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
          {tool.processing === 'local' ? 'Local' : 'Optional AI'}
        </span>
      </div>
    </button>
  );
}
