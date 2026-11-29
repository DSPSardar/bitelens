import type { Projection, WeightUnit } from '@bitelens/core';
import { useT } from '@/i18n';
import { DateCard } from './DateCard';
import { Card, T, Tag } from './kit';

/** The current goal date, or "Your date is paused" with one suggestion, or goal reached. */
export function ProjectionCard({
  projection,
  goalKg,
  unit,
}: {
  projection: Projection;
  goalKg: number;
  unit: WeightUnit;
}) {
  const t = useT();
  if (projection.status === 'paused') {
    return (
      <Card testID="date-paused">
        <T v="heading">{t('projection.pausedTitle')}</T>
        <T muted>{t(`projection.suggestion.${projection.suggestion}`)}</T>
      </Card>
    );
  }
  if (projection.status === 'reached') {
    return (
      <Card soft testID="date-reached">
        <T v="heading">{t('projection.reachedTitle')}</T>
        <T muted>{t('projection.reachedBody')}</T>
      </Card>
    );
  }
  return (
    <Card>
      <DateCard goalKg={goalKg} unit={unit} timeline={projection.timeline} />
      <Tag
        tone="neutral"
        label={t(projection.status === 'trend' ? 'projection.fromTrend' : 'projection.fromPlan')}
      />
    </Card>
  );
}
