import { ArrowLeft, Mail } from 'lucide-react';
import type { AppRoute, InfoPageSlug } from '../types/tools';

interface InfoPageProps {
  slug: InfoPageSlug;
  onNavigate: (route: AppRoute) => void;
}

const CONTENT: Record<InfoPageSlug, { title: string; lead: string; sections: Array<{ h: string; p: string[] }> }> = {
  about: {
    title: 'About FileSaathi',
    lead: 'Every File. Every Task. One Place. A practical online utilities platform built for clarity, privacy, and everyday reliability.',
    sections: [
      {
        h: 'What FileSaathi does',
        p: [
          'FileSaathi brings together essential file, PDF, image, job application, student, and everyday utility tools inside one organized interface.',
          'Instead of pushing users through popups, mandatory registrations, or watermarks, every implemented tool opens immediately and produces real downloadable files.',
        ],
      },
      {
        h: 'Current platform status',
        p: [
          'FileSaathi currently provides 144 active tools across 6 categories: 131 free local browser tools and 13 consent-gated Optional AI document tools. Heavy server-side Office layout rendering (LibreOffice) and full video/audio transcoding (FFmpeg) are intentionally not simulated—browser conversions and limitations are clearly noted inside each tool.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    lead: 'FileSaathi is engineered to minimize data movement. Most tools never send your files anywhere.',
    sections: [
      {
        h: 'Local Processing tools',
        p: [
          'All tools labeled "Local Processing"—including PDF manipulation, image editing, passport photo creation, signature enhancement, exact KB compression, file validation, calculators, QR code generation, and JSON/CSV converters—run strictly inside your web browser using JavaScript and Web APIs.',
          'Files selected in those tools are never uploaded to FileSaathi servers or third parties.',
        ],
      },
      {
        h: 'Optional AI Document tools',
        p: [
          'All 13 tools labeled "Optional AI Processing" (including Document Summarizer, Chat with Document, Resume Analyzer, Recruitment Notice Analyzer, Translator, Study Guide, Quiz & Flashcards, Cover Letter Draft, Text Rewriter, Grammar Checker, Meeting Minutes, Document Comparison, and Table Extractor) extract PDF text locally first.',
          'No text is transmitted unless you explicitly tick the consent checkbox and press the action button. When submitted, only the text you reviewed is sent over HTTPS to FileSaathi’s server and passed to the configured free-tier AI model with server-side storage disabled (`store: false`).',
          'To keep optional AI features sustainable without requiring logins, FileSaathi issues an anonymous HttpOnly session cookie (fs_sid) containing no personal information. New sessions start with 10 free AI credits and receive +2 credits each UTC day (unused credits carry forward up to a cap of 10). If AI is unavailable or your credits run out, all 131 local tools continue working normally.',
        ],
      },
      {
        h: 'Local browser storage',
        p: [
          'FileSaathi stores only non-sensitive preferences in your browser’s localStorage: your selected light/dark theme, your recently used tool IDs, and items you add to the Application Upload Checklist.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    lead: 'Simple, plain-language terms for using FileSaathi.',
    sections: [
      {
        h: 'Acceptable use',
        p: [
          'Use FileSaathi only for files and documents you own or have permission to process. Do not attempt to abuse or overload optional server-backed AI endpoints.',
        ],
      },
      {
        h: 'Verification of official requirements',
        p: [
          'FileSaathi does not issue legal, financial, medical, or official recruitment certifications. Always verify dates, eligibility criteria, photo dimensions, file sizes, and conversion formulas directly against the original official notification or university circular.',
        ],
      },
      {
        h: 'No warranty',
        p: [
          'Tools are provided as-is. Always inspect downloaded output files and keep backups of important originals before submitting them.',
        ],
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    lead: 'Clear answers about how FileSaathi works, what formats are supported, and how privacy is handled.',
    sections: [
      {
        h: 'Is registration or payment required?',
        p: ['No. FileSaathi does not require accounts, passwords, or email sign-ups to process and download files.'],
      },
      {
        h: 'Why didn’t Compress PDF shrink my file much?',
        p: ['If a PDF already contains tightly compressed text streams, structural optimization has limited savings. Switch to Scanned / Size-Priority Compression inside the tool to re-encode pages as compressed images.'],
      },
      {
        h: 'Why couldn’t Exact File Size Compressor hit 20 KB without resizing?',
        p: ['High-resolution photographs contain more visual detail than can fit in 20 KB even at low JPG quality. Enable gradual dimension downscaling or crop the frame tighter for smaller outputs.'],
      },
      {
        h: 'Can FileSaathi process password-protected PDFs?',
        p: ['Encrypted PDFs cannot be modified locally without decryption support. Please unlock your authorized copy before using editing tools.'],
      },
    ],
  },
  formats: {
    title: 'Supported Formats',
    lead: 'Honest overview of currently supported formats and technical boundaries.',
    sections: [
      {
        h: 'Currently supported in browser',
        p: [
          'PDF (.pdf): Merge, split, compress, rotate, delete, extract, reorder, page numbers, watermark, metadata inspection, text extraction, and rendering to JPG/PNG.',
          'Images (.jpg, .jpeg, .png, .webp, and decoding of .gif/.bmp): Compress, resize, crop, convert, rotate/flip, background replacement, watermark, blur/pixelate, passport photos, print sheets, and signature enhancement.',
          'Structured & Text files (.txt, .md, .csv, .json): Text to PDF, JSON↔CSV bidirectional conversion, and word/diff utilities.',
        ],
      },
      {
        h: 'Browser conversion limits & excluded engines',
        p: [
          'Office conversions (DOCX, XLSX, CSV, PPTX), PDF-to-Office exports, and scanned-document OCR (Tesseract.js WASM) run directly in your browser. Complex Office layouts, floating shapes, and scanned pages over 15 pages may simplify compared with desktop LibreOffice or server OCR.',
          'Heavy video/audio re-encoding (e.g., MP4 ↔ WebM or MP3 encoding via FFmpeg.wasm) is intentionally excluded to keep the app fast and avoid fake progress bars.',
          'Spreadsheet parsing uses SheetJS in safe data-only mode (formulas and embedded HTML disabled, 10 MB file size cap) inside your browser.',
        ],
      },
    ],
  },
  'how-it-works': {
    title: 'How It Works',
    lead: 'Three straightforward steps from upload to finished download.',
    sections: [
      {
        h: '1. Find your tool',
        p: ['Use the search bar (Ctrl K), category navigation, or All Tools directory to pick the exact operation you need.'],
      },
      {
        h: '2. Adjust settings locally',
        p: ['Upload your file or enter your numbers. Core tools process immediately in your browser using Canvas, pdf-lib, PDF.js, JSZip, and QR generation libraries.'],
      },
      {
        h: '3. Verify and download',
        p: ['Inspect the preview, original vs output file size, and actual pixel dimensions before saving the clean, unwatermarked file to your device.'],
      },
    ],
  },
  contact: {
    title: 'Contact',
    lead: 'Feedback, bug reports, and feature priorities.',
    sections: [
      {
        h: 'Reporting issues',
        p: [
          'Because FileSaathi does not run an account system or hidden telemetry, please note your browser name, approximate file size, and tool name when sharing a bug report with the site maintainer.',
          'No personal details or uploaded files are stored on the platform.',
        ],
      },
    ],
  },
};

export function InfoPage({ slug, onNavigate }: InfoPageProps) {
  const data = CONTENT[slug] || CONTENT.about;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate({ page: 'home' })}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>

      <header className="space-y-3 pb-6 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          {data.title}
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          {data.lead}
        </p>
      </header>

      <div className="space-y-8">
        {data.sections.map((sec) => (
          <section key={sec.h} className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {sec.h}
            </h2>
            {sec.p.map((para, i) => (
              <p key={i} className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                {para}
              </p>
            ))}
          </section>
        ))}
        {slug === 'contact' && (
          <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Get in Touch
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Have a question, suggestion, or issue to share? Reach out directly by email at{' '}
              <a
                href="mailto:aditya1819raj@gmail.com?subject=FileSaathi%20Enquiry"
                className="font-medium text-blue-700 dark:text-blue-400 hover:underline break-all"
              >
                aditya1819raj@gmail.com
              </a>
              .
            </p>
            <div>
              <a
                href="mailto:aditya1819raj@gmail.com?subject=FileSaathi%20Enquiry"
                className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Mail className="w-4 h-4" />
                Send Email
              </a>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
