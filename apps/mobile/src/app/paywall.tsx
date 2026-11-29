import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { backend } from '@/data/backend';
import { useEntitlements } from '@/data/hooks';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { buy, getOffers, restore, type Offer } from '@/lib/purchases';
import { useSession } from '@/state/session';
import { Button, Card, Choice, Notice, Row, Screen, T, Tag } from '@/ui/kit';
import { TOUCH, space, useColors } from '@/ui/theme';

const FEATURES = ['scans', 'recipes', 'planner', 'reprojection'] as const;

export default function Paywall() {
  const t = useT();
  const c = useColors();
  const client = useQueryClient();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const userId = useSession((s) => s.userId);
  const { tier } = useEntitlements();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    track('paywall_viewed', { source: from ?? 'app' });
    // Prices are read from RevenueCat; nothing is hard-coded.
    void getOffers().then((list) => {
      setOffers(list);
      setSelected((list.find((o) => o.kind === 'annual') ?? list[0])?.id ?? null);
    });
  }, [from]);

  /** After the paywall in onboarding: create the account, or save and open the app. */
  const leave = () => {
    if (from !== 'onboarding') return router.back();
    router.replace(backend.mode === 'supabase' && !userId ? '/auth' : '/finish');
  };

  const purchase = async () => {
    const offer = offers?.find((o) => o.id === selected);
    if (!offer) return;
    setBusy(true);
    setMessage(null);
    const outcome = await buy(offer);
    setBusy(false);
    if (outcome === 'purchased') {
      track(offer.trialDays ? 'trial_started' : 'purchase_completed', { package: offer.kind });
      await client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'tier' });
      leave();
    } else if (outcome === 'failed') {
      setMessage(t('paywall.failed'));
    }
  };

  const restorePurchases = async () => {
    setBusy(true);
    const found = await restore();
    setBusy(false);
    setMessage(found ? t('paywall.restored') : t('paywall.nothingToRestore'));
    if (found) await client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'tier' });
  };

  const open = (url: string | undefined) =>
    url ? void Linking.openURL(url) : setMessage(t('paywall.linkMissing'));
  const chosen = offers?.find((o) => o.id === selected);

  return (
    <Screen
      footer={
        <>
          {message ? (
            <T v="caption" muted center accessibilityLiveRegion="polite">
              {message}
            </T>
          ) : null}
          {tier === 'pro' ? null : (
            <Button
              testID="paywall-buy"
              label={
                chosen?.trialDays
                  ? t('paywall.startTrial', { days: chosen.trialDays })
                  : t('paywall.subscribe')
              }
              disabled={!chosen}
              loading={busy}
              onPress={purchase}
            />
          )}
          <Button
            testID="paywall-skip"
            kind="ghost"
            label={from === 'onboarding' ? t('paywall.continueFree') : t('common.close')}
            onPress={leave}
          />
          <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            {(
              [
                ['paywall.restore', restorePurchases],
                ['paywall.terms', () => open(process.env.EXPO_PUBLIC_TERMS_URL)],
                ['paywall.privacy', () => open(process.env.EXPO_PUBLIC_PRIVACY_URL)],
              ] as const
            ).map(([key, onPress]) => (
              <Pressable
                key={key}
                accessibilityRole="link"
                onPress={onPress}
                style={{ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.sm }}
              >
                <T v="caption" color={c.accent} style={{ textDecorationLine: 'underline' }}>
                  {t(key)}
                </T>
              </Pressable>
            ))}
          </Row>
        </>
      }
    >
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Tag label={t('paywall.badge')} />
        <T v="title">{t('paywall.title')}</T>
        <T muted>{t('paywall.body')}</T>
      </View>

      <Card>
        {FEATURES.map((feature) => (
          <Row key={feature} style={{ alignItems: 'flex-start' }}>
            <T color={c.accent} style={{ fontWeight: '700' }}>
              ✓
            </T>
            <View style={{ flex: 1 }}>
              <T v="label">{t(`paywall.features.${feature}`)}</T>
              <T v="caption" muted>
                {t(`paywall.features.${feature}Free`)}
              </T>
            </View>
          </Row>
        ))}
      </Card>

      {tier === 'pro' ? <Notice tone="accent">{t('paywall.alreadyPro')}</Notice> : null}
      {tier !== 'pro' && offers?.length === 0 ? (
        <Notice tone="accent">{t('paywall.unavailable')}</Notice>
      ) : null}
      {tier !== 'pro'
        ? (offers ?? []).map((offer) => (
            <Choice
              key={offer.id}
              testID={`offer-${offer.kind}`}
              label={`${t(`paywall.kind.${offer.kind}`)} · ${offer.priceString}`}
              {...(offer.trialDays
                ? { hint: t('paywall.trialHint', { days: offer.trialDays }) }
                : {})}
              selected={selected === offer.id}
              onPress={() => setSelected(offer.id)}
            />
          ))
        : null}
      <T v="caption" muted>
        {t('paywall.renewal')}
      </T>
    </Screen>
  );
}
