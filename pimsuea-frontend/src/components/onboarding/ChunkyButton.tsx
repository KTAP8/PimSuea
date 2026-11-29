import { cn } from '@/lib/utils';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement>;

/** Duolingo-style 3D button: thick bottom edge that "presses" on click. */
export function ChunkyButton({ className, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        'w-full h-12 rounded-2xl bg-primary text-primary-foreground font-bold tracking-wide uppercase text-sm',
        'border-b-4 border-[#044a52] transition-all active:translate-y-0.5 active:border-b-2',
        'hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30',
        'disabled:opacity-50 disabled:active:translate-y-0 disabled:active:border-b-4',
        className,
      )}
    />
  );
}
