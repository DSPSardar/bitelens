import { router } from 'expo-router';
import { View } from 'react-native';
import { APP_NAME } from '@bitelens/core';
import { backend } from '@/data/backend';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { PhotoSlot } from '@/ui/PhotoSlot';
import { Button, Screen, T } from '@/ui/kit';
import { space, useColors } from '@/ui/theme';

// Stock photo from Unsplash; see docs/PHOTO_CREDITS.md. Override with EXPO_PUBLIC_WELCOME_PHOTO_URL.
const WELCOME_PHOTO =
  'https://images.unsplash.com/photo-1680993032090-1ef7ea9b51e5?w=900&q=70&auto=format&fit=crop';

export default function Welcome() {
  const t = useT();
  const c = useColors();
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
          height={230}
          uri={process.env.EXPO_PUBLIC_WELCOME_PHOTO_URL ?? WELCOME_PHOTO}
        />
        <View style={{ gap: space.sm }}>
          <T v="label" muted>
            {APP_NAME}
          </T>
          <T v="title" style={{ fontSize: 38, lineHeight: 44 }}>
            {t('welcome.tagline')}
          </T>
          <T muted>{t('welcome.body')}</T>
          <View style={{ gap: space.xs, marginTop: space.sm }}>
            {(['scan', 'recipes', 'date'] as const).map((point) => (
              <View key={point} style={{ flexDirection: 'row', gap: space.sm }}>
                <T color={c.accent} style={{ fontWeight: '700' }}>
                  ✓
                </T>
                <T style={{ flex: 1 }}>{t(`welcome.points.${point}`)}</T>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}
