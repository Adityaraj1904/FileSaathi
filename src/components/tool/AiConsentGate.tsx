import { Cloud } from 'lucide-react';

interface AiConsentGateProps {
  accepted: boolean;
  onChange: (checked: boolean) => void;
  charCount: number;
}

export function AiConsentGate({ accepted, onChange, charCount }: AiConsentGateProps) {
  return (
    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <Cloud className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
        <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
          <p className="font-semibold">Cloud-based optional AI processing</p>
          <p className="text-amber-900/85 dark:text-amber-200/85 mt-0.5">
            Clicking process sends the text shown in the editor above ({charCount.toLocaleString()} characters)
            to FileSaathi’s server and external AI provider for processing. Do not submit sensitive identity
            numbers, passwords, or confidential records. Text extraction from PDFs runs locally first.
          </p>
        </div>
      </div>

      <label className="flex items-center gap-2.5 pt-1 text-xs sm:text-sm font-medium text-amber-950 dark:text-amber-100 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 rounded border-amber-400 text-blue-700 focus:ring-blue-600"
        />
        <span>I understand and consent to sending this text for optional cloud AI processing.</span>
      </label>
    </div>
  );
}
