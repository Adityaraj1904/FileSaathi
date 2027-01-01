import { ChevronRight, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCategoryById, getToolsByCategory } from '../data/toolsRegistry';
import type { AppRoute, ToolCategoryId } from '../types/tools';
import { ToolCard } from '../components/ui/ToolCard';
import { ToolIcon } from '../components/ui/ToolIcon';

interface CategoryPageProps {
  categoryId: ToolCategoryId;
  onNavigate: (route: AppRoute) => void;
}

export function CategoryPage({ categoryId, onNavigate }: CategoryPageProps) {
  const category = getCategoryById(categoryId);
  const tools = getToolsByCategory(categoryId);
  const [aiDisabled, setAiDisabled] = useState(false);

  useEffect(() => {
    if (categoryId !== 'ai') {
      setAiDisabled(false);
      return;
    }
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
  }, [categoryId]);

  if (!category) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <button type="button" onClick={() => onNavigate({ page: 'home' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <button type="button" onClick={() => onNavigate({ page: 'all-tools' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
          All Tools
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-900 dark:text-slate-200 font-medium">{category.name}</span>
      </nav>

      <div className="flex items-start gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
          <ToolIcon name={category.iconName} className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {category.name}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {category.description}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums pt-1">
            {categoryId === 'ai' && aiDisabled
              ? `${tools.length} tools preserved · temporarily unavailable`
              : `${tools.length} functional tools available`}
          </p>
        </div>
      </div>

      {categoryId === 'ai' && aiDisabled && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-4 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200"
        >
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>AI features are temporarily unavailable and will return in a future update.</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {tools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} onOpen={(id) => onNavigate({ page: 'tool', toolId: id })} />
        ))}
      </div>
    </div>
  );
}
