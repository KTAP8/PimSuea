import { useCallback, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { getAttribution } from '@/lib/attribution';
import { isAiAssistantSource } from '@/lib/referralSources';
import { track } from '@/lib/analytics';

/**
 * Required onboarding (once, right after sign-up): what the shirts are for + how they heard
 * about us (+ AI tool). First name is optional and pre-filled from Google.
 */
export function useProfileQuestions() {
  const { user, profile, refreshProfile } = useAuth();
  const googleName = (user?.user_metadata?.full_name as string | undefined)?.trim() ?? '';
  const [purpose, setPurpose] = useState<string | null>(profile?.design_purpose ?? null);
  const [source, setSource] = useState<string | null>(profile?.referral_source ?? null);
  const [aiTool, setAiTool] = useState<string | null>(profile?.referral_detail ?? null);
  const [firstName, setFirstName] = useState<string>(profile?.first_name ?? googleName.split(' ')[0] ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const canSave = purpose !== null && source !== null && (!isAiAssistantSource(source) || aiTool !== null);

  const save = useCallback(async () => {
    if (!user || !canSave) return false;
    setSaving(true);
    setError(false);
    const attribution = getAttribution();
    const name = firstName.trim();
    const { error: err } = await supabase.from('profiles').update({
      design_purpose: purpose,
      referral_source: source,
      referral_detail: isAiAssistantSource(source) ? aiTool : null,
      onboarding_completed: true,
      ...(name ? { first_name: name } : {}),
      ...(googleName ? { full_name: googleName } : {}),
      ...(attribution ? { attribution } : {}),
    }).eq('id', user.id);
    if (err) {
      setSaving(false);
      setError(true);
      return false;
    }
    track('onboarding_completed', { purpose, source });
    // Wait for the fresh profile so the onboarding gate doesn't bounce the user straight back.
    await refreshProfile();
    setSaving(false);
    return true;
  }, [user, canSave, purpose, source, aiTool, firstName, googleName, refreshProfile]);

  return { purpose, setPurpose, source, setSource, aiTool, setAiTool, firstName, setFirstName, canSave, save, saving, error };
}
