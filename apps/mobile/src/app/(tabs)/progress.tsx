import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  daysBetween,
  displayWeight,
  inputWeightToKg,
  type IsoDate,
  type Timeline,
} from '@bitelens/core';
import { projectionFor, useAddWeight, useEntitlements, usePlanState } from '@/data/hooks';
import { deviceLocale, useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { formatDay, needsYear, todayIso } from '@/lib/dates';
import { ProjectionCard } from '@/ui/ProjectionCard';
import { WeightChart } from '@/ui/charts';
import { Button, Card, Field, Loading, Row, Screen, T } from '@/ui/kit';
import { space, useColors } from '@/ui/theme';

export default function Progress() {
  const t = useT();
  const c = useColors();
  const today = todayIso();
  const { loading, profile, goal, weights, projection } = usePlanState(today);
  const { limits } = useEntitlements();
  const addWeight = useAddWeight();
  const [entry, setEntry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const useTrend = limits?.reprojection ?? false;

  /** How the estimated date moved: the projection as it stood on each weigh-in day. */
  const history = useMemo(() => {
    if (!profile || !goal || profile.mode !== 'lose') return [];
    const rows: { date: IsoDate; timeline: Timeline | null }[] = [];
    for (const w of weights.filter((x) => x.date >= goal.createdOn)) {
      const p = projectionFor(profile, goal, weights, w.date, useTrend);
      const timeline = p && (p.status === 'formula' || p.status === 'trend') ? p.timeline : null;
      const previous = rows[rows.length - 1];
      if (!previous || previous.timeline?.latestDate !== timeline?.latestDate)
        rows.push({ date: w.date, timeline });
    }
    return rows.slice(-6).reverse();
  }, [profile, goal, weights, useTrend]);

  if (loading) return <Loading />;
  if (!profile) return <Redirect href="/" />;
  const unit = profile.weightUnit;
  const first = weights[0];
  const latest = weights[weights.length - 1];
  const points = first
    ? weights.map((w) => ({ x: daysBetween(first.date, w.date), y: displayWeight(w.kg, unit) }))
    : [];

  const save = () => {
    const kg = Math.round(inputWeightToKg(Number(entry.replace(',', '.')), unit) * 10) / 10;
    if (!(kg >= 30 && kg <= 300)) return setError(t('onboarding.weight.invalid'));
    setError(null);
    addWeight.mutate(
      { kg, date: today },
      {
        onSuccess: () => {
          // The weight itself is never sent to analytics.
          track('weigh_in_logged');
          setEntry('');
        },
      },
    );
  };

  return (
    <Screen>
      <T v="title">{t('progress.title')}</T>

      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="label" muted>
            {t('progress.current')}
          </T>
          {latest ? (
            <T v="caption" muted>
              {formatDay(latest.date, deviceLocale)}
            </T>
          ) : null}
        </Row>
        <Row style={{ alignItems: 'baseline' }}>
          <T v="display" testID="current-weight">
            {latest ? displayWeight(latest.kg, unit) : '–'}
          </T>
          <T muted>{unit}</T>
        </Row>
        {points.length > 1 ? (
          <WeightChart
            points={points}
            {...(goal ? { goalY: displayWeight(goal.goalKg, unit) } : {})}
          />
        ) : (
          <T v="caption" muted>
            {t('progress.chartHint')}
          </T>
        )}
      </Card>

      <Card>
        <T v="heading">{t('progress.weighIn')}</T>
        <Row style={{ alignItems: 'flex-end' }}>
          <Field
            testID="weigh-in"
            label={t('progress.todayWeight')}
            suffix={unit}
            keyboardType="decimal-pad"
            maxLength={5}
            value={entry}
            onChangeText={setEntry}
          />
          <View style={{ width: 120 }}>
            <Button
              testID="weigh-in-save"
              label={t('common.save')}
              loading={addWeight.isPending}
              onPress={save}
            />
          </View>
        </Row>
        {error ? <T color={c.danger}>{error}</T> : null}
        <T v="caption" muted>
          {t('progress.weighInTip')}
        </T>
      </Card>

      {projection && goal ? (
        <ProjectionCard projection={projection} goalKg={goal.goalKg} unit={unit} />
      ) : null}
      {goal && !useTrend ? (
        <Card soft>
          <T v="label">{t('progress.trendUpsellTitle')}</T>
          <T v="caption" muted>
            {t('progress.trendUpsellBody')}
          </T>
          <Button
            kind="secondary"
            label={t('today.seePro')}
            onPress={() => router.push('/paywall?from=reprojection')}
          />
        </Card>
      ) : null}

      {history.length > 0 ? (
        <>
          <T v="heading" style={{ marginTop: space.sm }}>
            {t('progress.history')}
          </T>
          <Card testID="date-history">
            {history.map((row) => (
              <Row
                key={row.date}
                style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
              >
                <T v="caption" muted style={{ width: 96 }}>
                  {formatDay(row.date, deviceLocale)}
                </T>
                <T style={{ flex: 1 }}>
                  {row.timeline
                    ? t('progress.historyRange', {
                        from: formatDay(
                          row.timeline.earliestDate,
                          deviceLocale,
                          needsYear(row.timeline.earliestDate, row.timeline.latestDate, today),
                        ),
                        to: formatDay(
                          row.timeline.latestDate,
                          deviceLocale,
                          needsYear(row.timeline.earliestDate, row.timeline.latestDate, today),
                        ),
                      })
                    : t('progress.historyPaused')}
                </T>
              </Row>
            ))}
            <T v="caption" muted>
              {t('progress.historyNote')}
            </T>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
