import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useState } from 'react';
import type { AppRoute } from '../../types/tools';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenSearch: () => void;
  dark: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ label: string; route: AppRoute }> = [
  { label: 'All Tools', route: { page: 'all-tools' } },
  { label: 'PDF', route: { page: 'category', category: 'pdf' } },
  { label: 'Images', route: { page: 'category', category: 'image' } },
  { label: 'Applications', route: { page: 'category', category: 'application' } },
  { label: 'Students', route: { page: 'category', category: 'student' } },
  { label: 'AI Tools', route: { page: 'category', category: 'ai' } },
];

export function Header({ route, onNavigate, onOpenSearch, dark, onToggleTheme }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (item: AppRoute) => {
    if (item.page === 'all-tools') return route.page === 'all-tools';
    if (item.page === 'category') return route.page === 'category' && route.category === item.category;
    return false;
  };

  const handleNav = (target: AppRoute) => {
    onNavigate(target);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-sm no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6 lg:gap-8">
        {/* Zone 1: Brand mark & single-line wordmark */}
        <button
          type="button"
          onClick={() => handleNav({ page: 'home' })}
          className="flex items-center gap-2.5 text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
        >
          <BrandLogo className="w-7 h-7 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight">FileSaathi</span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.route);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 text-slate-900 dark:border-blue-500 dark:text-white'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick search & theme switch (no login buttons) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white transition-colors text-sm cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Search tools"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden md:inline-block font-mono text-[11px] text-slate-400 dark:text-slate-500 pl-1">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={dark ? 'Light theme' : 'Dark theme'}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F19]">
          <nav className="max-w-7xl mx-auto px-4 py-3 grid grid-cols-2 gap-1.5" aria-label="Mobile navigation">
            <button
              type="button"
              onClick={() => handleNav({ page: 'home' })}
              className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Home
            </button>
            {NAV_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive(item.route)
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav({ page: 'category', category: 'converter' })}
              className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Converters
            </button>
            <button
              type="button"
              onClick={() => handleNav({ page: 'info', slug: 'privacy' })}
              className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => handleNav({ page: 'info', slug: 'about' })}
              className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              About
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
