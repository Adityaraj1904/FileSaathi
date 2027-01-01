import { AlertCircle, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';

interface FileDropzoneProps {
  accept?: string;
  multiple?: boolean;
  maxSizeMB?: number;
  title?: string;
  subtitle?: string;
  formatsLabel?: string;
  onFiles: (files: File[]) => void;
  compact?: boolean;
}

export function FileDropzone({
  accept,
  multiple = false,
  maxSizeMB = 50,
  title = 'Drop your file here',
  subtitle = 'or select from your device',
  formatsLabel,
  onFiles,
  compact = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateAndEmit = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const arr = Array.from(fileList);
    const selected = multiple ? arr : [arr[0]];

    const maxBytes = maxSizeMB * 1024 * 1024;
    for (const file of selected) {
      if (file.size === 0) {
        setError(`"${file.name}" appears to be empty (0 bytes). Please select a valid file.`);
        return;
      }
      if (file.size > maxBytes) {
        setError(
          `"${file.name}" is larger than the recommended ${maxSizeMB} MB browser limit. Try compressing or splitting it first.`
        );
        return;
      }
      if (accept && accept !== '*') {
        const rules = accept.split(',').map((r) => r.trim().toLowerCase());
        const ext = `.${(file.name.split('.').pop() || '').toLowerCase()}`;
        const mime = (file.type || '').toLowerCase();
        const matches = rules.some((rule) => {
          if (rule.endsWith('/*')) {
            return mime.startsWith(rule.replace('/*', '/'));
          }
          if (rule.startsWith('.')) {
            return ext === rule;
          }
          return mime === rule;
        });
        if (!matches) {
          setError(`"${file.name}" does not match the accepted format (${accept}).`);
          return;
        }
      }
    }

    onFiles(selected);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          validateAndEmit(e.dataTransfer.files);
        }}
        className={`relative w-full rounded-xl border-2 border-dashed transition-colors cursor-pointer text-center flex flex-col items-center justify-center ${
          compact ? 'px-6 py-7' : 'px-6 py-12 sm:py-14'
        } ${
          dragging
            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-slate-900'
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => validateAndEmit(e.target.files)}
          className="sr-only"
          aria-label="Browse files"
        />
        <div className="w-11 h-11 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-blue-700 dark:text-blue-400 mb-3">
          <UploadCloud className="w-5 h-5" />
        </div>
        <p className="text-base font-semibold text-slate-900 dark:text-white">{title}</p>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>
        <span className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors">
          Browse {multiple ? 'Files' : 'File'}
        </span>
        {formatsLabel && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">{formatsLabel}</p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
