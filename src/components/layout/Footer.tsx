import { CATEGORIES } from '../../data/toolsRegistry';
import type { AppRoute, InfoPageSlug } from '../../types/tools';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

const INFO_LINKS: Array<{ label: string; slug: InfoPageSlug }> = [
  { label: 'About FileSaathi', slug: 'about' },
  { label: 'How It Works', slug: 'how-it-works' },
  { label: 'Supported Formats', slug: 'formats' },
  { label: 'Frequently Asked Questions', slug: 'faq' },
  { label: 'Privacy Policy', slug: 'privacy' },
  { label: 'Terms of Use', slug: 'terms' },
  { label: 'Contact', slug: 'contact' },
];

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F19] mt-20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="flex items-center gap-2.5 text-slate-900 dark:text-white cursor-pointer"
            >
              <BrandLogo className="w-7 h-7" />
              <span className="font-display text-lg font-bold tracking-tight">FileSaathi</span>
            </button>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs">
              Every File. Every Task. One Place. Practical online utilities designed for students,
              applicants, educators, and everyday document work—without forced sign-ups or watermarks.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 leading-relaxed max-w-xs">
              Core PDF, image, and utility tools process files locally in your browser. Optional AI
              document tools send text only after your explicit consent.
            </p>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Tool Categories</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'all-tools' })}
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  All Tools Directory
                </button>
              </li>
              {CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'category', category: cat.id })}
                    className="text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Information & Privacy</h3>
            <ul className="space-y-2.5 text-sm">
              {INFO_LINKS.map((link) => (
                <li key={link.slug}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'info', slug: link.slug })}
                    className="text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-500">
          <p>© {new Date().getFullYear()} FileSaathi. Free-access document and file utilities.</p>
          <p>Always verify critical deadlines and upload specifications with official portals.</p>
        </div>
      </div>
    </footer>
  );
}
