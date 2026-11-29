import { AnimatePresence, motion } from 'framer-motion';
import { PartyPopper } from 'lucide-react';

/** Little encouraging line that pops in after a pick. */
export function Cheer({ text }: { text: string | null }) {
  return (
    <div className="mt-4 h-6" aria-live="polite">
      <AnimatePresence>
        {text && (
          <motion.p
            key={text}
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-center gap-1.5 text-sm font-semibold text-primary"
          >
            <PartyPopper className="h-4 w-4" /> {text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
