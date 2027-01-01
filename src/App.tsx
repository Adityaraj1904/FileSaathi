import { useEffect, useState } from 'react';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { SearchModal } from './components/layout/SearchModal';
import { getRecentToolIds, recordRecentTool } from './lib/format';
import { AllToolsPage } from './pages/AllToolsPage';
import { CategoryPage } from './pages/CategoryPage';
import { HomePage } from './pages/HomePage';
import { InfoPage } from './pages/InfoPage';
import { ToolPage } from './pages/ToolPage';
import type { AppRoute, InfoPageSlug, ToolCategoryId } from './types/tools';

function parseHash(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!hash) return { page: 'home' };
  if (hash === 'tools') return { page: 'all-tools' };
  if (hash.startsWith('category/')) {
    const category = hash.slice('category/'.length) as ToolCategoryId;
    return { page: 'category', category };
  }
  if (hash.startsWith('tool/')) {
    return { page: 'tool', toolId: hash.slice('tool/'.length) };
  }
  if (hash.startsWith('info/')) {
    return { page: 'info', slug: hash.slice('info/'.length) as InfoPageSlug };
  }
  return { page: 'home' };
}

function toHash(route: AppRoute): string {
  switch (route.page) {
    case 'home': return '#/';
    case 'all-tools': return '#/tools';
    case 'category': return `#/category/${route.category}`;
    case 'tool': return `#/tool/${route.toolId}`;
    case 'info': return `#/info/${route.slug}`;
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHash());
  const [searchOpen, setSearchOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentToolIds());
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('filesaathi_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('filesaathi_theme', dark ? 'dark' : 'light');
    } catch { /* ignore */ }
  }, [dark]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const navigate = (next: AppRoute) => {
    if (next.page === 'tool') {
      recordRecentTool(next.toolId);
      setRecentIds(getRecentToolIds());
    }
    const targetHash = toHash(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(next);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <Header
        route={route}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
      />

      <main className="flex-1">
        {route.page === 'home' && <HomePage onNavigate={navigate} recentIds={recentIds} />}
        {route.page === 'all-tools' && <AllToolsPage onNavigate={navigate} />}
        {route.page === 'category' && <CategoryPage categoryId={route.category} onNavigate={navigate} />}
        {route.page === 'tool' && <ToolPage toolId={route.toolId} onNavigate={navigate} />}
        {route.page === 'info' && <InfoPage slug={route.slug} onNavigate={navigate} />}
      </main>

      <Footer onNavigate={navigate} />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectTool={(toolId) => navigate({ page: 'tool', toolId })}
      />
    </div>
  );
}
