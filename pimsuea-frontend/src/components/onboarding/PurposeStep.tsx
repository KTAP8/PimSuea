import { useLanguage } from '@/i18n/LanguageContext';
import { PURPOSE_OPTIONS, type PurposeValue } from '@/content/onboardingOptions';
import { PhotoTile } from './PhotoTile';
import { StepHeading } from './StepHeading';
import { Cheer } from './Cheer';

type Props = { kicker: string; value: string | null; onSelect: (v: string) => void };

export function PurposeStep({ kicker, value, onSelect }: Props) {
  const o = useLanguage().t.onboarding;
  const cheer = value ? o.purposes[value as PurposeValue]?.cheer ?? null : null;
  return (
    <div>
      <StepHeading kicker={kicker} title={o.purposeTitle} subtitle={o.purposeSubtitle} />
      <div role="radiogroup" aria-label={o.purposeTitle} className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {PURPOSE_OPTIONS.map((p) => (
          <PhotoTile key={p.value} image={p.image} alt={p.alt} icon={p.icon}
            label={o.purposes[p.value].label} desc={o.purposes[p.value].desc}
            selected={value === p.value} onSelect={() => onSelect(p.value)} />
        ))}
      </div>
      <Cheer text={cheer} />
    </div>
  );
}
