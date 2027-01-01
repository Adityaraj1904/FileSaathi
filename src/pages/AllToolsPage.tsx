import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORIES, TOOLS, searchTools } from '../data/toolsRegistry';
import type { AppRoute, ToolCategoryId } from '../types/tools';
import { ToolCard } from '../components/ui/ToolCard';

interface AllToolsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AllToolsPage({ onNavigate }: AllToolsPageProps) {
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<ToolCategoryId | 'all'>('all');

  const filtered = useMemo(() => {
    const byQuery = searchTools(query);
    if (selectedCat === 'all') return byQuery;
    return byQuery.filter((t) => t.category === selectedCat);
  }, [query, selectedCat]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          All Tools Directory
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Browse all {TOOLS.length} working FileSaathi utilities. Every listed tool performs real file or
          calculation processing—no placeholders.
        </p>
      </div>

      {/* Search & Category Filters */}
      <div className="space-y-4">
        <div className="relative max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, task, or file format…"
            className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
              selectedCat === 'all'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All ({TOOLS.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = TOOLS.filter((t) => t.category === cat.id).length;
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat.shortName} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-white">No tools match your search</p>
          <p className="text-sm text-slate-500">Try clearing the filter or searching with simpler words.</p>
          <button
            type="button"
            onClick={() => { setQuery(''); setSelectedCat('all'); }}
            className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpen={(id) => onNavigate({ page: 'tool', toolId: id })} />
          ))}
        </div>
      )}
    </div>
  );
}
