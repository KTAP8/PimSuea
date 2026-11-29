import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Timer } from 'lucide-react';
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher';
import { OnboardingProgress } from './OnboardingProgress';

type Props = {
  stepKey: string;
  direction: 1 | -1;
  progress: number;
  total: number;
  progressLabel: string;
  timeLabel: string;
  backLabel: string;
  onBack?: () => void;
  children: React.ReactNode;
};

/** Card + header (back, progress, time pill, language) + sliding step container. */
export function OnboardingShell({ stepKey, direction, progress, total, progressLabel, timeLabel, backLabel, onBack, children }: Props) {
  const reduce = useReducedMotion();
  const offset = reduce ? 0 : 48;
  return (
    <div className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-[#eaf5f6] to-gray-50 px-4 py-8 flex items-center justify-center">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-amber-300/25 blur-3xl" />
      <div className="relative w-full max-w-lg md:max-w-3xl rounded-3xl bg-white p-5 sm:p-7 shadow-xl ring-1 ring-black/5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={!onBack}
            aria-label={backLabel}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-gray-500 transition hover:bg-gray-100 disabled:invisible"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <OnboardingProgress value={progress} total={total} label={progressLabel} />
          <LanguageSwitcher compact />
        </div>
        <div className="mt-3 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            <Timer className="h-3.5 w-3.5" /> {timeLabel}
          </span>
        </div>
        <div className="relative mt-4">
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={stepKey}
              custom={direction}
              initial={{ opacity: 0, x: direction * offset }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -direction * offset }}
              transition={{ duration: reduce ? 0 : 0.25, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
