import { ArrowRight } from 'lucide-react';
import { formatBytes, formatPercentChange } from '../../lib/format';

interface FileComparisonBarProps {
  originalSize: number;
  processedSize: number;
  originalDims?: string;
  processedDims?: string;
  label?: string;
}

export function FileComparisonBar({
  originalSize,
  processedSize,
  originalDims,
  processedDims,
  label,
}: FileComparisonBarProps) {
  const smaller = processedSize <= originalSize;
  const pct = formatPercentChange(originalSize, processedSize);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div>
          <span className="block text-xs text-slate-500 dark:text-slate-400">Original</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatBytes(originalSize)}
          </span>
          {originalDims && (
            <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {originalDims}
            </span>
          )}
        </div>

        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />

        <div>
          <span className="block text-xs text-slate-500 dark:text-slate-400">Output</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatBytes(processedSize)}
          </span>
          {processedDims && (
            <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {processedDims}
            </span>
          )}
        </div>
      </div>

      <div className="text-right">
        <span
          className={`font-mono text-sm font-semibold tabular-nums ${
            smaller ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {pct}
        </span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">
          {label || (smaller ? 'Size reduced' : 'Size increased')}
        </span>
      </div>
    </div>
  );
}
