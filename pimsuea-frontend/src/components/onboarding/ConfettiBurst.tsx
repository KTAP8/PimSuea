import { motion } from 'framer-motion';

const COLORS = ['#08636D', '#F59E0B', '#EC4899', '#22C55E', '#8B5CF6', '#3B82F6'];
const PIECES = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const dist = 90 + ((i * 37) % 70);
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist - 30, rot: (i * 53) % 360, color: COLORS[i % COLORS.length], round: i % 3 === 0 };
});

/** One-shot radial confetti burst (pure framer-motion, no extra deps). */
export function ConfettiBurst() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          className={p.round ? 'absolute h-2 w-2 rounded-full' : 'absolute h-3 w-1.5 rounded-sm'}
          style={{ backgroundColor: p.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 60], opacity: [1, 1, 0], rotate: p.rot + 180, scale: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut', delay: 0.1 }}
        />
      ))}
    </div>
  );
}
