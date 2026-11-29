type Props = { kicker?: string; title: string; subtitle?: string };

export function StepHeading({ kicker, title, subtitle }: Props) {
  return (
    <div className="mb-5 text-center">
      {kicker && <p className="text-xs font-bold uppercase tracking-wider text-primary/70">{kicker}</p>}
      <h1 className="mt-1 text-2xl sm:text-[1.7rem] font-extrabold leading-tight text-gray-900">{title}</h1>
      {subtitle && <p className="mt-1.5 text-sm text-gray-500">{subtitle}</p>}
    </div>
  );
}
