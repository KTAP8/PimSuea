import { AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { PRODUCTION_PAUSE_COPY, useAnnouncementPeriod } from '@/content/productionPause';
import { cn } from '@/lib/utils';

type Props = {
  variant?: 'app' | 'marketing';
};

/** Date-driven year-end closure notice. Hidden outside the announcement window. */
export function ProductionPauseBanner({ variant = 'app' }: Props) {
  const { lang } = useLanguage();
  const show = useAnnouncementPeriod();
  if (!show) return null;

  const copy = PRODUCTION_PAUSE_COPY[lang === 'th' ? 'th' : 'en'];
  const compact = variant === 'marketing';

  return (
    <div
      role="status"
      className={cn(
        'w-full border-b border-amber-200 bg-amber-50 text-amber-950',
        compact ? 'px-4 py-2' : 'px-4 py-2.5 md:px-6',
      )}
    >
      <p className={cn('mx-auto flex max-w-5xl items-start gap-2', compact ? 'text-xs sm:text-sm' : 'text-sm')}>
        <AlertTriangle className={cn('shrink-0 text-amber-700', compact ? 'mt-0.5 h-3.5 w-3.5' : 'mt-0.5 h-4 w-4')} aria-hidden="true" />
        <span className="font-medium leading-snug">{copy.banner}</span>
      </p>
    </div>
  );
}
