import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAiAssistantSource } from '@/lib/referralSources';
import { track } from '@/lib/analytics';
import type { useProfileQuestions } from '@/hooks/useProfileQuestions';

export const ONBOARDING_STEPS = ['purpose', 'source', 'name', 'done'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
/** Steps that count toward the progress bar (done is the celebration). */
export const QUESTION_STEP_COUNT = 3;

const ADVANCE_DELAY_MS = 650;
const REDIRECT_DELAY_MS = 1600;

type Q = ReturnType<typeof useProfileQuestions>;

/** Drives the one-question-per-screen onboarding: auto-advance on pick, back, save, celebrate, redirect. */
export function useOnboardingFlow(q: Q, next: string) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const step = ONBOARDING_STEPS[index];

  useEffect(() => { track('onboarding_step', { step }); }, [step]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const go = useCallback((to: number, delay = 0) => {
    if (timer.current) clearTimeout(timer.current);
    const move = () => { setDirection(to > index ? 1 : -1); setIndex(to); };
    if (delay) timer.current = setTimeout(move, delay); else move();
  }, [index]);

  const choosePurpose = (v: string) => { q.setPurpose(v); go(1, ADVANCE_DELAY_MS); };

  const chooseSource = (v: string) => {
    q.setSource(v);
    q.setAiTool(null);
    if (isAiAssistantSource(v)) { if (timer.current) clearTimeout(timer.current); return; }
    go(2, ADVANCE_DELAY_MS);
  };

  const chooseAiTool = (v: string) => { q.setAiTool(v); go(2, ADVANCE_DELAY_MS); };

  const back = () => { if (index > 0 && step !== 'done') go(index - 1); };

  const finish = async () => {
    if (!(await q.save())) return;
    go(3);
    timer.current = setTimeout(() => navigate(next, { replace: true }), REDIRECT_DELAY_MS);
  };

  return { step, index, direction, choosePurpose, chooseSource, chooseAiTool, back, finish };
}
