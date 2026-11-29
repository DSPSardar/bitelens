import { Redirect } from 'expo-router';
import { useProfile } from '@/data/hooks';
import { useOnboarding } from '@/state/onboarding';
import { useSession } from '@/state/session';
import { Loading } from '@/ui/kit';

/** Decides where the app opens: welcome, sign-in, finishing setup, or Today. */
export default function Index() {
  const { ready, userId } = useSession();
  const pending = useOnboarding((s) => s.pending);
  const profile = useProfile();

  if (!ready) return <Loading />;
  if (!userId) return <Redirect href={pending ? '/auth' : '/welcome'} />;
  if (profile.isLoading) return <Loading />;
  if (profile.data) return <Redirect href="/(tabs)/today" />;
  return <Redirect href={pending ? '/finish' : '/welcome'} />;
}
