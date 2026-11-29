import { motion, useReducedMotion } from 'framer-motion';
import { Smile } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { ChunkyButton } from './ChunkyButton';
import { StepHeading } from './StepHeading';

type Props = {
  kicker: string;
  name: string;
  onName: (v: string) => void;
  onSubmit: () => void;
  saving: boolean;
  error: boolean;
};

export function NameStep({ kicker, name, onName, onSubmit, saving, error }: Props) {
  const o = useLanguage().t.onboarding;
  const reduce = useReducedMotion();
  const hasName = name.trim().length > 0;
  return (
    <form className="mx-auto max-w-md" onSubmit={(e) => { e.preventDefault(); if (!saving) onSubmit(); }}>
      <StepHeading kicker={kicker} title={o.nameTitle} subtitle={o.nameHint} />
      <div className="flex items-center gap-3 rounded-2xl border-2 border-b-4 border-gray-200 bg-white px-3 focus-within:border-primary">
        <Smile className="h-6 w-6 shrink-0 text-primary" />
        <input
          autoFocus
          autoComplete="given-name"
          aria-label={o.namePlaceholder}
          placeholder={o.namePlaceholder}
          value={name}
          onChange={(e) => onName(e.target.value)}
          className="h-14 w-full bg-transparent text-lg font-semibold text-gray-900 outline-none placeholder:font-normal placeholder:text-gray-400"
        />
      </div>
      {error && (
        <motion.p role="alert" animate={reduce ? undefined : { x: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 0.4 }}
          className="mt-3 text-center text-sm font-medium text-red-600">
          {o.saveError}
        </motion.p>
      )}
      <ChunkyButton type="submit" className="mt-6" disabled={saving}>
        {saving ? o.saving : hasName ? o.letsGo : o.skip}
      </ChunkyButton>
    </form>
  );
}
