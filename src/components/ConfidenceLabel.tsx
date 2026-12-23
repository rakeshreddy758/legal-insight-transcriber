import type { ConfidenceLevel } from '../types';

interface ConfidenceLabelProps {
  level: ConfidenceLevel;
  reason?: string;
  showReason?: boolean;
}

export function ConfidenceLabel({ level, reason, showReason = false }: ConfidenceLabelProps) {
  const style =
    level === 'High'
      ? {
          text: 'text-teal-300',
          dot: 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.7)]',
          label: 'High confidence',
        }
      : level === 'Medium'
      ? {
          text: 'text-amber-300',
          dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]',
          label: 'Medium confidence',
        }
      : {
          text: 'text-rose-300',
          dot: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.65)]',
          label: 'Low confidence',
        };

  return (
    <div className={showReason ? 'space-y-1' : 'inline-flex items-center'}>
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${style.text}`}
        title={reason || style.label}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
        {style.label}
      </span>
      {showReason && reason && (
        <p className="text-xs text-[#A6B1C5] leading-relaxed">{reason}</p>
      )}
    </div>
  );
}
