import { motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = { icon: LucideIcon; bubble: string; label: string; selected: boolean; onSelect: () => void };

/** Chunky square choice tile with a coloured icon bubble. */
export function IconTile({ icon: Icon, bubble, label, selected, onSelect }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileTap={reduce ? undefined : { scale: 0.94 }}
      animate={selected && !reduce ? { scale: [1, 1.07, 1] } : { scale: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-b-4 px-2 py-3 text-center transition-colors',
        'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30',
        selected ? 'border-primary bg-primary/10' : 'border-gray-200 bg-white hover:bg-gray-50',
      )}
    >
      <span className={cn('grid h-11 w-11 place-items-center rounded-2xl shadow-sm', bubble)}>
        <Icon className="h-5 w-5" />
      </span>
      <span className={cn('text-xs sm:text-sm font-bold leading-tight', selected ? 'text-primary' : 'text-gray-700')}>{label}</span>
    </motion.button>
  );
}
