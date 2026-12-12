import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/auth.store';
import { resolvePostAuthRoute, type OnboardingStep } from '@/utils/onboarding';
import { StartupScreen } from '@/components/StartupScreen';

/**
 * Root route. Routes ONLY after secure-store hydration resolves AND (when
 * authenticated) the customer profile has been loaded. Returns a startup
 * loading state until then.
 */
export default function AppIndex() {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const profileLoaded = useAuthStore((s) => s.profileLoaded);
  const onboardingComplete = useAuthStore((s) => s.onboardingComplete);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let resumeStep: OnboardingStep | undefined;
      if (hydrated && isAuthenticated && profileLoaded && !onboardingComplete) {
        const saved = await useAuthStore.getState().getOnboardingStep();
        if (saved === 'name' || saved === 'vehicle' || saved === 'address') resumeStep = saved;
      }
      const route = resolvePostAuthRoute({
        hydrated,
        isAuthenticated,
        profileLoaded,
        profile: { onboardingComplete },
        resumeStep,
      });
      if (!cancelled && route) router.replace(route);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, isAuthenticated, profileLoaded, onboardingComplete, router]);

  return <StartupScreen label="Starting CarCare…" />;
}
