import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import {
  PORTION_MAX,
  PORTION_MIN,
  needsCheck,
  scaleItem,
  totalCalories,
  type MealType,
  type ScanItem,
} from '@bitelens/core';
import { backend } from '@/data/backend';
import { useDayPlan, useEntitlements, useLogMeal, usePlanState, useRecipes } from '@/data/hooks';
import type { ScanOutcome } from '@/data/types';
import { formatNumber, useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { todayIso } from '@/lib/dates';
import { PhotoSlot } from '@/ui/PhotoSlot';
import { SlotPicker, slotForNow } from '@/ui/SlotPicker';
import { Button, Card, Notice, Row, Screen, T, Tag } from '@/ui/kit';
import { TOUCH, space, useColors } from '@/ui/theme';

/** One editable line on the confirm screen: the AI's item plus the user's changes. */
interface Draft {
  key: number;
  original: ScanItem;
  name: string;
  factor: number;
}

type Phase =
  | { name: 'pick' }
  | { name: 'scanning'; uri: string }
  | { name: 'confirm'; uri: string; photoPath: string | null; notes: string; sample: boolean }
  | { name: 'error'; code: Extract<ScanOutcome, { ok: false }>['error'] | 'no_permission' };

export default function Scan() {
  const t = useT();
  const c = useColors();
  const today = todayIso();
  const [phase, setPhase] = useState<Phase>({ name: 'pick' });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [slot, setSlot] = useState<MealType>(slotForNow());
  const edited = useRef(false);

  const { profile, goal } = usePlanState(today);
  const { limits } = useEntitlements();
  const recipes = useRecipes().data ?? [];
  const plan =
    useDayPlan(
      today,
      goal?.dailyTargetKcal ?? null,
      profile?.vegetarian ?? false,
      limits?.planner ?? false,
    ).data ?? null;
  const logMeal = useLogMeal();

  const markEdited = () => {
    if (!edited.current) {
      edited.current = true;
      track('scan_edited');
    }
  };

  async function run(asset: { uri: string; width: number; height: number }) {
    setPhase({ name: 'scanning', uri: asset.uri });
    const outcome = await backend
      .scanMeal(asset)
      .catch((): ScanOutcome => ({ ok: false, error: 'scan_failed' }));
    if (!outcome.ok) return setPhase({ name: 'error', code: outcome.error });
    edited.current = false;
    setDrafts(
      outcome.result.items.map((item, key) => ({
        key,
        original: item,
        name: item.name,
        factor: 1,
      })),
    );
    setPhase({
      name: 'confirm',
      uri: asset.uri,
      photoPath: outcome.photoPath,
      notes: outcome.result.notes,
      sample: outcome.sample,
    });
  }

  async function start(source: 'camera' | 'library' | 'sample') {
    if (source === 'sample') {
      // Demo mode only: shows the confirm screen with a labelled sample, no photo needed.
      track('scan_started', { source });
      return run({ uri: '', width: 0, height: 0 });
    }
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return setPhase({ name: 'error', code: 'no_permission' });
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.9,
      exif: false,
    };
    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset) return;
    track('scan_started', { source });
    await run({ uri: asset.uri, width: asset.width, height: asset.height });
  }

  const update = (key: number, patch: Partial<Draft>) => {
    markEdited();
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  };
  const remove = (key: number) => {
    markEdited();
    setDrafts((list) => list.filter((d) => d.key !== key));
  };
  const finalItems = drafts.map((d) => ({
    ...scaleItem(d.original, d.factor),
    name: d.name.trim() || d.original.name,
  }));
  const total = totalCalories(finalItems);

  function save(photoPath: string | null) {
    logMeal.mutate(
      {
        plan,
        recipes,
        log: {
          date: today,
          source: 'scan',
          slot,
          items: finalItems.map(({ confidence: _confidence, ...item }) => item),
          totalKcal: total,
          photoPath,
        },
      },
      {
        onSuccess: () => {
          track('scan_confirmed', { item_count: finalItems.length });
          router.back();
        },
      },
    );
  }

  // ---------------------------------------------------------------- choose a photo
  if (phase.name === 'pick') {
    return (
      <Screen
        footer={
          <>
            <Button
              testID="scan-camera"
              label={t('scan.takePhoto')}
              onPress={() => start('camera')}
            />
            <Button
              testID="scan-library"
              kind="secondary"
              label={t('scan.choosePhoto')}
              onPress={() => start('library')}
            />
            {backend.mode === 'local' ? (
              <Button
                testID="scan-sample"
                kind="secondary"
                label={t('scan.trySample')}
                onPress={() => start('sample')}
              />
            ) : null}
            <Button
              kind="ghost"
              label={t('scan.manualInstead')}
              onPress={() => router.replace('/log-manual')}
            />
          </>
        }
      >
        <CloseRow />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md }}>
          <View
            style={{
              width: 120,
              height: 120,
              borderRadius: 60,
              backgroundColor: c.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="camera" size={52} color={c.accent} />
          </View>
          <T v="title" center>
            {t('scan.title')}
          </T>
          <T muted center>
            {t('scan.tips')}
          </T>
        </View>
      </Screen>
    );
  }

  if (phase.name === 'scanning') {
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
          <PhotoSlot uri={phase.uri || null} label={t('scan.photoAlt')} height={280} />
          <Row style={{ justifyContent: 'center' }}>
            <ActivityIndicator color={c.accent} />
            <T accessibilityLiveRegion="polite">{t('scan.working')}</T>
          </Row>
        </View>
      </Screen>
    );
  }

  if (phase.name === 'error') {
    const limitReached = phase.code === 'scan_limit_reached';
    return (
      <Screen
        footer={
          <>
            {limitReached ? (
              <Button
                label={t('today.seePro')}
                onPress={() => router.replace('/paywall?from=scan_limit')}
              />
            ) : null}
            {phase.code !== 'scan_limit_reached' ? (
              <Button label={t('common.tryAgain')} onPress={() => setPhase({ name: 'pick' })} />
            ) : null}
            <Button
              kind="ghost"
              label={t('scan.manualInstead')}
              onPress={() => router.replace('/log-manual')}
            />
          </>
        }
      >
        <CloseRow />
        <View
          style={{ flex: 1, justifyContent: 'center', gap: space.md }}
          testID={`scan-error-${phase.code}`}
        >
          <T v="title">{t(`scan.error.${phase.code}.title`)}</T>
          <T muted>{t(`scan.error.${phase.code}.body`)}</T>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------- confirm
  const nothingFound = drafts.length === 0;
  return (
    <Screen
      footer={
        nothingFound ? (
          <>
            <Button label={t('scan.retake')} onPress={() => setPhase({ name: 'pick' })} />
            <Button
              kind="ghost"
              label={t('scan.manualInstead')}
              onPress={() => router.replace('/log-manual')}
            />
          </>
        ) : (
          <>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="label" muted>
                {t('scan.total')}
              </T>
              <Row>
                <T v="title" testID="scan-total">
                  {formatNumber(total)}
                </T>
                <T muted>{t('common.kcal')}</T>
                <Tag label={t('common.estimate')} />
              </Row>
            </Row>
            <Button
              testID="scan-save"
              label={t('scan.save')}
              loading={logMeal.isPending}
              onPress={() => save(phase.photoPath)}
            />
          </>
        )
      }
    >
      <CloseRow />
      <PhotoSlot uri={phase.uri || null} label={t('scan.photoAlt')} height={180} />
      {phase.sample ? <Notice>{t('scan.sample')}</Notice> : null}

      {nothingFound ? (
        <View style={{ gap: space.sm }} testID="scan-no-food">
          <T v="title">{t('scan.noFoodTitle')}</T>
          <T muted>{phase.notes || t('scan.noFoodBody')}</T>
        </View>
      ) : (
        <>
          <T v="title">{t('scan.confirmTitle')}</T>
          <T muted>{t('scan.confirmBody')}</T>
          {drafts.map((d) => {
            const scaled = scaleItem(d.original, d.factor);
            return (
              <Card key={d.key} testID={`scan-item-${d.key}`}>
                <Row>
                  <TextInput
                    accessibilityLabel={t('scan.nameLabel')}
                    value={d.name}
                    onChangeText={(name) => update(d.key, { name })}
                    style={{
                      flex: 1,
                      fontSize: 20,
                      fontWeight: '600',
                      color: c.text,
                      minHeight: TOUCH,
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('scan.removeItem', { name: d.name })}
                    onPress={() => remove(d.key)}
                    style={{
                      minWidth: TOUCH,
                      minHeight: TOUCH,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="trash-outline" size={22} color={c.muted} />
                  </Pressable>
                </Row>
                {needsCheck(d.original) ? <Tag tone="warn" label={t('scan.notSure')} /> : null}
                <Row style={{ justifyContent: 'space-between' }}>
                  <T muted style={{ flex: 1 }}>
                    {d.original.portion_text
                      ? t('scan.portionLine', {
                          amount: d.original.portion_text,
                          percent: Math.round(d.factor * 100),
                        })
                      : t('scan.portionOnly', { percent: Math.round(d.factor * 100) })}
                  </T>
                  <T v="heading">
                    {formatNumber(scaled.calories)} {t('common.kcal')}
                  </T>
                </Row>
                <Slider
                  accessibilityLabel={t('scan.portionLabel', { name: d.name })}
                  minimumValue={PORTION_MIN}
                  maximumValue={PORTION_MAX}
                  step={0.05}
                  value={d.factor}
                  onValueChange={(factor) => update(d.key, { factor })}
                  minimumTrackTintColor={c.accent}
                  maximumTrackTintColor={c.border}
                  thumbTintColor={c.accent}
                  style={{ height: TOUCH }}
                />
                <T v="caption" muted>
                  {t('scan.macros', {
                    protein: scaled.protein_g,
                    carbs: scaled.carbs_g,
                    fat: scaled.fat_g,
                  })}
                </T>
              </Card>
            );
          })}
          {phase.notes && !phase.sample ? (
            <T v="caption" muted>
              {phase.notes}
            </T>
          ) : null}
          <T v="label" muted>
            {t('scan.whichMeal')}
          </T>
          <SlotPicker value={slot} onChange={setSlot} />
        </>
      )}
    </Screen>
  );
}

function CloseRow() {
  const t = useT();
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      onPress={() => router.back()}
      style={{
        minWidth: TOUCH,
        minHeight: TOUCH,
        justifyContent: 'center',
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name="close" size={28} color={c.text} />
    </Pressable>
  );
}
