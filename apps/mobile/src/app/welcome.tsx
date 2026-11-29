import { router } from 'expo-router';
import { View } from 'react-native';
import { APP_NAME } from '@bitelens/core';
import { backend } from '@/data/backend';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { PhotoSlot } from '@/ui/PhotoSlot';
import { Button, Screen, T } from '@/ui/kit';
import { space } from '@/ui/theme';

export default function Welcome() {
  const t = useT();
  return (
    <Screen
      footer={
        <>
          <Button
            testID="get-started"
            label={t('welcome.start')}
            onPress={() => {
              track('onboarding_started');
              router.push('/onboarding');
            }}
          />
          {backend.mode === 'supabase' ? (
            <Button
              kind="ghost"
              label={t('welcome.haveAccount')}
              onPress={() => router.push('/auth')}
            />
          ) : null}
          <T v="caption" muted center>
            {t('common.disclaimer')}
          </T>
        </>
      }
    >
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <PhotoSlot
          label={t('welcome.photoAlt')}
          height={280}
          uri={process.env.EXPO_PUBLIC_WELCOME_PHOTO_URL}
        />
        <View style={{ gap: space.sm }}>
          <T v="label" muted>
            {APP_NAME}
          </T>
          <T v="title" style={{ fontSize: 38, lineHeight: 44 }}>
            {t('welcome.tagline')}
          </T>
          <T muted>{t('welcome.body')}</T>
        </View>
      </View>
    </Screen>
  );
}
