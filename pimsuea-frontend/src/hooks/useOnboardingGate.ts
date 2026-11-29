import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { withNext } from '@/lib/nextPath';

const EXEMPT = /^\/(onboarding|login|register|reset-password|unsubscribe)(\/|$)/;

/**
 * Real accounts must answer the two onboarding questions once (right after sign-up).
 * Returns the /onboarding URL to redirect to, or null. Guests are never gated.
 */
export function useOnboardingGate(): string | null {
  const { user, isGuest, profile, profileLoading } = useAuth();
  const location = useLocation();
  if (!user || isGuest || profileLoading || !profile) return null;
  if (profile.onboarding_completed === true) return null;
  if (EXEMPT.test(location.pathname)) return null;
  return withNext('/onboarding', location.pathname + location.search);
}
