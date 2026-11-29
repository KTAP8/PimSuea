import { motion, useReducedMotion } from 'framer-motion';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = { image: string; alt: string; icon: LucideIcon; label: string; desc: string; selected: boolean; onSelect: () => void };

/** Large photo choice tile with icon bubble, label and a bouncy check when picked. */
export function PhotoTile({ image, alt, icon: Icon, label, desc, selected, onSelect }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileHover={reduce ? undefined : { y: -3 }}
      whileTap={reduce ? undefined : { scale: 0.96 }}
      animate={selected && !reduce ? { scale: [1, 1.05, 1] } : { scale: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'group relative aspect-[4/5] md:aspect-[3/4] overflow-hidden rounded-2xl border-2 border-b-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30',
        selected ? 'border-primary' : 'border-gray-200 hover:border-primary/40',
      )}
    >
      <img src={image} alt={alt} loading="eager" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      <div className={cn('absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent transition-colors', selected && 'from-primary/90 via-primary/30')} />
      <span className="absolute left-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-xl bg-white/95 text-primary shadow">
        <Icon className="h-5 w-5" />
      </span>
      {selected && (
        <motion.span
          initial={reduce ? false : { scale: 0, rotate: -45 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 15 }}
          className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-primary text-white ring-2 ring-white"
        >
          <Check className="h-5 w-5" strokeWidth={3} />
        </motion.span>
      )}
      <span className="absolute inset-x-3 bottom-3 text-white">
        <span className="block text-base font-extrabold leading-tight drop-shadow">{label}</span>
        <span className="mt-0.5 block text-xs leading-snug text-white/85">{desc}</span>
      </span>
    </motion.button>
  );
}
