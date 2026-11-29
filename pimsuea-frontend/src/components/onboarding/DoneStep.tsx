import { motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { ConfettiBurst } from './ConfettiBurst';

/** Celebration screen shown briefly after saving, before redirect. */
export function DoneStep({ name }: { name: string }) {
  const o = useLanguage().t.onboarding;
  const reduce = useReducedMotion();
  const first = name.trim();
  return (
    <div className="flex flex-col items-center py-8 text-center" aria-live="polite">
      <div className="relative">
        {!reduce && <ConfettiBurst />}
        {!reduce && (
          <motion.span className="absolute inset-0 rounded-full bg-primary/30"
            initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 0.9, repeat: 1, ease: 'easeOut' }} />
        )}
        <motion.div
          initial={reduce ? false : { scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="relative grid h-20 w-20 place-items-center rounded-full bg-primary text-white shadow-lg"
        >
          <Check className="h-10 w-10" strokeWidth={3} />
        </motion.div>
      </div>
      <motion.h1 initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
        className="mt-6 text-2xl font-extrabold text-gray-900">
        {o.doneTitle.replace('{name}', first ? `, ${first}` : '')}
      </motion.h1>
      <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }}
        className="mt-2 text-sm text-gray-500">
        {o.doneSubtitle}
      </motion.p>
    </div>
  );
}
