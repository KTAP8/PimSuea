import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@/i18n/LanguageContext';
import { useProfileQuestions } from '@/hooks/useProfileQuestions';
import { QUESTION_STEP_COUNT, useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PurposeStep } from '@/components/onboarding/PurposeStep';
import { SourceStep } from '@/components/onboarding/SourceStep';
import { NameStep } from '@/components/onboarding/NameStep';
import { DoneStep } from '@/components/onboarding/DoneStep';
import { nextFromLocation } from '@/lib/nextPath';
import { track } from '@/lib/analytics';

/** Required once, right after sign-up (see useOnboardingGate). Then back to where the user was. */
export default function Onboarding() {
  const o = useLanguage().t.onboarding;
  const q = useProfileQuestions();
  const flow = useOnboardingFlow(q, nextFromLocation(useLocation().search));

  useEffect(() => { track('onboarding_shown'); }, []);

  const kicker = o.stepOf.replace('{n}', String(flow.index + 1)).replace('{total}', String(QUESTION_STEP_COUNT));
  const done = flow.step === 'done';

  return (
    <OnboardingShell
      stepKey={flow.step}
      direction={flow.direction}
      progress={done ? QUESTION_STEP_COUNT : flow.index}
      total={QUESTION_STEP_COUNT}
      progressLabel={kicker}
      timeLabel={o.timePill}
      backLabel={o.back}
      onBack={flow.index > 0 && !done ? flow.back : undefined}
    >
      {flow.step === 'purpose' && <PurposeStep kicker={kicker} value={q.purpose} onSelect={flow.choosePurpose} />}
      {flow.step === 'source' && (
        <SourceStep kicker={kicker} source={q.source} aiTool={q.aiTool} onSource={flow.chooseSource} onAiTool={flow.chooseAiTool} />
      )}
      {flow.step === 'name' && (
        <NameStep kicker={kicker} name={q.firstName} onName={q.setFirstName} onSubmit={() => void flow.finish()} saving={q.saving} error={q.error} />
      )}
      {done && <DoneStep name={q.firstName} />}
    </OnboardingShell>
  );
}
