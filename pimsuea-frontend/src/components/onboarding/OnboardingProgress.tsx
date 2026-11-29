import { motion } from 'framer-motion';

type Props = { value: number; total: number; label: string };

/** Segmented, animated progress bar with a subtle shine. */
export function OnboardingProgress({ value, total, label }: Props) {
  return (
    <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="relative h-3 flex-1 overflow-hidden rounded-full bg-gray-200">
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-primary"
            initial={false}
            animate={{ width: i < value ? '100%' : '0%' }}
            transition={{ type: 'spring', stiffness: 140, damping: 20 }}
          >
            <span className="absolute left-2 right-2 top-[3px] h-1 rounded-full bg-white/30" />
          </motion.div>
        </div>
      ))}
    </div>
  );
}
