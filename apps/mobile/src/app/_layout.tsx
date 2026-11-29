import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { backend } from '@/data/backend';
import '@/i18n';
import { identify } from '@/lib/analytics';
import { configurePurchases } from '@/lib/purchases';
import { useSession } from '@/state/session';
import { useColors } from '@/ui/theme';

export default function RootLayout() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
  );
  const setUser = useSession((s) => s.setUser);
  const c = useColors();

  useEffect(() => {
    const apply = (userId: string | null) => {
      setUser(userId);
      // Local demo mode has no real account to tie analytics or purchases to.
      const accountId = backend.mode === 'supabase' ? userId : null;
      identify(accountId);
      void configurePurchases(accountId);
    };
    void backend.auth.getUserId().then(apply);
    return backend.auth.onChange((userId) => {
      if (userId === null) client.clear();
      apply(userId);
    });
  }, [client, setUser]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
