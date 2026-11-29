import { useQueryClient } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import {
  ageOn,
  cmToFtIn,
  createPlan,
  displayWeight,
  type DeficitLevel,
  type HeightUnit,
  type WeightUnit,
} from '@bitelens/core';
import { backend } from '@/data/backend';
import { useEntitlements, usePlanState, useSaveGoal, useSaveProfile } from '@/data/hooks';
import type { Profile } from '@/data/types';
import { useT } from '@/i18n';
import { todayIso } from '@/lib/dates';
import { restore } from '@/lib/purchases';
import { useOnboarding } from '@/state/onboarding';
import { Button, Card, Loading, Notice, Row, Screen, T } from '@/ui/kit';
import { TOUCH, radius, space, useColors } from '@/ui/theme';

const DEFICITS: DeficitLevel[] = ['gentle', 'standard', 'faster'];

export default function Settings() {
  const t = useT();
  const c = useColors();
  const client = useQueryClient();
  const today = todayIso();
  const { loading, profile, goal, weights } = usePlanState(today);
  const { tier } = useEntitlements();
  const saveProfile = useSaveProfile();
  const saveGoal = useSaveGoal();
  const [message, setMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (loading) return <Loading />;
  if (!profile) return <Redirect href="/" />;

  const latestKg = weights[weights.length - 1]?.kg ?? goal?.startKg ?? null;
  const height =
    profile.heightUnit === 'cm'
      ? `${Math.round(profile.heightCm)} cm`
      : `${cmToFtIn(profile.heightCm).ft} ft ${cmToFtIn(profile.heightCm).inches} in`;

  /** Changing pace builds a new plan with the engine, so every safety rule applies again. */
  const changePace = (deficit: DeficitLevel) => {
    if (!goal || latestKg === null || deficit === profile.deficit) return;
    const next: Profile = { ...profile, deficit };
    const result = createPlan(
      {
        sex: next.sex,
        birthDate: next.birthDate,
        heightCm: next.heightCm,
        weightKg: latestKg,
        goalKg: goal.goalKg,
        activity: next.activity,
        deficit,
        pregnantOrBreastfeeding: next.pregnantOrBreastfeeding,
        medicalConditions: next.medicalConditions,
        doctorAcknowledged: next.doctorAcknowledged,
      },
      today,
    );
    if (!result.ok) return setMessage(t('settings.paceUnavailable'));
    setMessage(result.plan.floorApplied ? t('date.floorNote') : null);
    // Profile first, then the goal, so the two are never out of step.
    saveProfile.mutate(next, {
      onSuccess: () =>
        saveGoal.mutate({
          startKg: latestKg,
          goalKg: goal.goalKg,
          dailyTargetKcal: result.plan.targetKcal,
          createdOn: today,
        }),
    });
  };

  const open = (url: string | undefined) =>
    url ? void Linking.openURL(url) : setMessage(t('paywall.linkMissing'));

  const deleteAccount = () =>
    Alert.alert(t('settings.deleteTitle'), t('settings.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await backend.auth.deleteAccount();
            useOnboarding.getState().reset();
            client.clear();
            router.replace('/welcome');
          } catch {
            setMessage(t('settings.deleteFailed'));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);

  const pills = <V extends string>(
    value: V,
    options: readonly V[],
    label: (v: V) => string,
    onChange: (v: V) => void,
    id: string,
  ) => (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}
    >
      {options.map((o) => (
        <Pressable
          key={o}
          testID={`${id}-${o}`}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === o }}
          onPress={() => onChange(o)}
          style={{
            minHeight: TOUCH,
            minWidth: 64,
            paddingHorizontal: space.md,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            backgroundColor: value === o ? c.accent : c.sunken,
          }}
        >
          <T v="label" color={value === o ? c.onAccent : c.muted}>
            {label(o)}
          </T>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Screen>
      <T v="title">{t('settings.title')}</T>
      {message ? <Notice>{message}</Notice> : null}

      <T v="heading">{t('settings.profile')}</T>
      <Card>
        <Line label={t('settings.age')} value={String(ageOn(profile.birthDate, today))} />
        <Line label={t('settings.height')} value={height} />
        {latestKg !== null ? (
          <Line
            label={t('settings.weight')}
            value={`${displayWeight(latestKg, profile.weightUnit)} ${profile.weightUnit}`}
          />
        ) : null}
        {goal ? (
          <Line
            label={t('settings.goalWeight')}
            value={`${displayWeight(goal.goalKg, profile.weightUnit)} ${profile.weightUnit}`}
          />
        ) : null}
        <Line label={t('settings.activity')} value={t(`onboarding.activity.${profile.activity}`)} />
        <Line
          label={t('settings.food')}
          value={t(profile.vegetarian ? 'onboarding.food.vegetarian' : 'onboarding.food.all')}
        />
      </Card>

      {goal && profile.mode === 'lose' ? (
        <>
          <T v="heading">{t('settings.pace')}</T>
          <Card>
            {pills(
              profile.deficit,
              DEFICITS,
              (d) => t(`settings.paceOption.${d}`),
              changePace,
              'pace',
            )}
            <T v="caption" muted>
              {t('settings.paceNote')}
            </T>
          </Card>
        </>
      ) : null}

      <T v="heading">{t('settings.units')}</T>
      <Card>
        {pills(
          profile.weightUnit,
          ['kg', 'lb'] as const,
          (u) => u,
          (u: WeightUnit) => saveProfile.mutate({ ...profile, weightUnit: u }),
          'unit-weight',
        )}
        {pills(
          profile.heightUnit,
          ['cm', 'ft'] as const,
          (u) => u,
          (u: HeightUnit) => saveProfile.mutate({ ...profile, heightUnit: u }),
          'unit-height',
        )}
      </Card>

      <T v="heading">{t('settings.subscription')}</T>
      <Card>
        <Line
          label={t('settings.plan')}
          value={t(tier === 'pro' ? 'settings.planPro' : 'settings.planFree')}
        />
        <Button
          kind="secondary"
          label={t(tier === 'pro' ? 'settings.viewPro' : 'today.seePro')}
          onPress={() => router.push('/paywall?from=settings')}
        />
        <Button
          kind="ghost"
          label={t('paywall.restore')}
          onPress={async () => {
            const found = await restore();
            setMessage(found ? t('paywall.restored') : t('paywall.nothingToRestore'));
            if (found)
              await client.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'tier' });
          }}
        />
      </Card>

      <T v="heading">{t('settings.about')}</T>
      <Card testID="disclaimer">
        <T>{t('common.disclaimer')}</T>
        <T v="caption" muted>
          {t('settings.estimateNote')}
        </T>
        {profile.medicalConditions.length > 0 ? (
          <T v="caption" muted>
            {t('onboarding.doctor.body')}
          </T>
        ) : null}
        <Row>
          <Button
            kind="ghost"
            label={t('paywall.terms')}
            onPress={() => open(process.env.EXPO_PUBLIC_TERMS_URL)}
          />
          <Button
            kind="ghost"
            label={t('paywall.privacy')}
            onPress={() => open(process.env.EXPO_PUBLIC_PRIVACY_URL)}
          />
        </Row>
      </Card>

      <T v="heading">{t('settings.account')}</T>
      <Card>
        {backend.mode === 'local' ? (
          <T v="caption" muted>
            {t('settings.demoMode')}
          </T>
        ) : null}
        {backend.mode === 'supabase' ? (
          <Button
            kind="secondary"
            label={t('settings.signOut')}
            onPress={() => void backend.auth.signOut().then(() => router.replace('/'))}
          />
        ) : null}
        <Button
          testID="delete-account"
          kind="danger"
          label={t('settings.delete')}
          loading={deleting}
          onPress={deleteAccount}
        />
        <T v="caption" muted>
          {t('settings.deleteNote')}
        </T>
      </Card>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <T muted>{label}</T>
      <T v="label" style={{ fontSize: 17 }}>
        {value}
      </T>
    </Row>
  );
}
