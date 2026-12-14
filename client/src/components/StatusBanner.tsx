import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type BannerVariant = 'success' | 'error' | 'info';

interface StatusBannerProps {
  variant: BannerVariant;
  message: string;
  onDismiss?: () => void;
}

export function StatusBanner({ variant, message, onDismiss }: StatusBannerProps) {
  const Icon = variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertCircle : Info;

  return (
    <div
      className={`banner banner-${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div className="banner-body">
        <Icon size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="banner-close"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
