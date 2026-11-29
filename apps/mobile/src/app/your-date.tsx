import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { Share, View } from 'react-native';
import { useT, formatNumber } from '@/i18n';
import { track } from '@/lib/analytics';
import { todayIso } from '@/lib/dates';
import { planFromAnswers, useOnboarding } from '@/state/onboarding';
import { DateCard, dateSentence } from '@/ui/DateCard';
import { WeightChart } from '@/ui/charts';
import { Button, Card, Notice, Row, Screen, T, Tag } from '@/ui/kit';
import { space } from '@/ui/theme';

/** The result screen: the estimated goal date, the daily target and a simple weight curve. */
export default function YourDate() {
  const t = useT();
  const answers = useOnboarding((s) => s.answers);
  const result = planFromAnswers(answers, todayIso());
  const plan = result?.ok ? result.plan : null;

  useEffect(() => {
    if (plan) track('date_screen_viewed');
    // Viewed once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!plan) return <Redirect href="/onboarding" />;
  const unit = answers.weightUnit;
  const weeks = plan.timeline.weeks;
  // A gentle curve from today's weight to the goal over the estimated weeks.
  const curve = Array.from({ length: weeks + 1 }, (_, week) => ({
    x: week,
    y: plan.startKg - ((plan.startKg - plan.goalKg) * week) / weeks,
  }));

  const share = async () => {
    try {
      const done = await Share.share({
        message: `${dateSentence(t, plan.goalKg, unit, plan.timeline)} ${t('date.shareTail')}`,
      });
      if (done.action !== Share.dismissedAction) track('date_shared');
    } catch {
      // Sharing is not available here (for example on some web browsers).
    }
  };

  return (
    <Screen
      footer={
        <>
          <Button
            testID="date-continue"
            label={t('common.continue')}
            onPress={() => router.push('/paywall?from=onboarding')}
          />
          <Button kind="ghost" label={t('date.share')} onPress={share} />
        </>
      }
    >
      <T v="heading" muted>
        {t('date.heading')}
      </T>
      <Card style={{ padding: space.lg, gap: space.md }}>
        <DateCard goalKg={plan.goalKg} unit={unit} timeline={plan.timeline} large />
        <WeightChart points={curve.slice(0, 1)} projected={curve} goalY={plan.goalKg} />
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="label" muted>
            {t('date.targetLabel')}
          </T>
          <Tag label={t('common.estimate')} />
        </Row>
        <Row style={{ alignItems: 'baseline' }}>
          <T v="display" testID="target-kcal">
            {formatNumber(plan.targetKcal)}
          </T>
          <T muted>{t('date.kcalPerDay')}</T>
        </Row>
        {plan.floorApplied ? (
          <T v="caption" muted>
            {t('date.floorNote')}
          </T>
        ) : null}
      </Card>

      {plan.doctorCheckAdvised ? <Notice>{t('onboarding.doctor.body')}</Notice> : null}
      <View>
        <T v="caption" muted>
          {t('date.howItWorks')}
        </T>
        <T v="caption" muted>
          {t('common.disclaimer')}
        </T>
      </View>
    </Screen>
  );
}
