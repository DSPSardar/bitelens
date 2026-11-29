import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { deviceLocale, useT } from '@/i18n';
import { todayIso } from '@/lib/dates';
import { commitOnboarding } from '@/state/onboarding';
import { Button, Loading, Screen, T } from '@/ui/kit';

/** Saves the finished quiz to the account, then opens the app. */
export default function Finish() {
  const t = useT();
  const client = useQueryClient();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    commitOnboarding(todayIso(), deviceLocale)
      .then(async () => {
        await client.invalidateQueries();
        if (!cancelled) router.replace('/(tabs)/today');
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt, client]);

  if (!failed) return <Loading />;
  return (
    <Screen
      footer={
        <Button
          label={t('common.tryAgain')}
          onPress={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      }
    >
      <T v="title">{t('finish.failedTitle')}</T>
      <T muted>{t('finish.failedBody')}</T>
    </Screen>
  );
}
