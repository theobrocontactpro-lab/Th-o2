import { CheckCircle2, Hourglass, Sparkles, AlertTriangle } from 'lucide-react';

interface StatusBannerProps {
  message: string;
  tone?: 'active' | 'waiting' | 'success' | 'danger';
  rightText?: string;
}

export function StatusBanner({ message, tone = 'waiting', rightText }: StatusBannerProps) {
  const styles = {
    active: 'bg-[#FF6B57]/15 border-[#FF6B57]/50 text-[#FFD9D3]',
    waiting: 'bg-[#171B30] border-[#2C3354] text-slate-200',
    success: 'bg-[#34D399]/15 border-[#34D399]/50 text-[#D1FAE5]',
    danger: 'bg-[#FB7185]/15 border-[#FB7185]/50 text-[#FFE4E6]',
  };

  const Icon =
    tone === 'active'
      ? Sparkles
      : tone === 'success'
        ? CheckCircle2
        : tone === 'danger'
          ? AlertTriangle
          : Hourglass;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-sm font-medium ${styles[tone]}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      {rightText && (
        <span className="text-xs font-mono tabular-nums text-slate-300 shrink-0 whitespace-nowrap">
          {rightText}
        </span>
      )}
    </div>
  );
}
