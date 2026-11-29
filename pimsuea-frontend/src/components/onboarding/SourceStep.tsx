import { AnimatePresence, motion } from 'framer-motion';
import { useLanguage } from '@/i18n/LanguageContext';
import { SOURCE_OPTIONS } from '@/content/onboardingOptions';
import { AI_ASSISTANT_TOOLS, isAiAssistantSource } from '@/lib/referralSources';
import { cn } from '@/lib/utils';
import { IconTile } from './IconTile';
import { StepHeading } from './StepHeading';

type Props = {
  kicker: string;
  source: string | null;
  aiTool: string | null;
  onSource: (v: string) => void;
  onAiTool: (v: string) => void;
};

export function SourceStep({ kicker, source, aiTool, onSource, onAiTool }: Props) {
  const o = useLanguage().t.onboarding;
  const label = (v: string) => (o.referral as Record<string, string>)[v] ?? v;
  const aiLabel = (v: string) => (o.aiTools as Record<string, string>)[v] ?? v;
  return (
    <div className="mx-auto max-w-lg">
      <StepHeading kicker={kicker} title={o.sourceTitle} subtitle={o.sourceSubtitle} />
      <div role="radiogroup" aria-label={o.sourceTitle} className="grid grid-cols-3 gap-2.5">
        {SOURCE_OPTIONS.map((s) => (
          <IconTile key={s.value} icon={s.icon} bubble={s.bubble} label={label(s.value)}
            selected={source === s.value} onSelect={() => onSource(s.value)} />
        ))}
      </div>
      <AnimatePresence initial={false}>
        {isAiAssistantSource(source) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-4 rounded-2xl bg-violet-50 p-3">
              <p className="mb-2 text-center text-sm font-bold text-violet-900">{o.whichAiTool}</p>
              <div role="radiogroup" aria-label={o.whichAiTool} className="flex flex-wrap justify-center gap-2">
                {AI_ASSISTANT_TOOLS.map((a) => (
                  <button key={a.value} type="button" role="radio" aria-checked={aiTool === a.value}
                    onClick={() => onAiTool(a.value)}
                    className={cn(
                      'min-h-10 rounded-xl border-2 border-b-4 px-3.5 text-sm font-semibold transition active:translate-y-0.5 active:border-b-2',
                      aiTool === a.value ? 'border-violet-600 bg-violet-600 text-white' : 'border-violet-200 bg-white text-violet-900 hover:bg-violet-100',
                    )}>
                    {aiLabel(a.value)}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
