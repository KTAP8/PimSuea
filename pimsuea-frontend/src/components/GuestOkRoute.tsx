import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboardingGate } from '@/hooks/useOnboardingGate';

/**
 * Pages anyone can use (catalog, product, studio). Waits for auth + any guest claim.
 * Guests are never redirected; a new real account answers onboarding first, then comes back here.
 */
export function GuestOkRoute() {
  const { user, isGuest, loading, profile, profileLoading } = useAuth();
  const onboardingUrl = useOnboardingGate();
  const awaitingInitialProfile = Boolean(user && !isGuest && profileLoading && !profile);
  if (loading || awaitingInitialProfile) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-primary" aria-label="Loading" />
      </div>
    );
  }
  if (onboardingUrl) return <Navigate to={onboardingUrl} replace />;
  return <Outlet />;
}
