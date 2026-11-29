import { displayWeight, type Timeline, type WeightUnit } from '@bitelens/core';
import { View } from 'react-native';
import { deviceLocale, useT } from '@/i18n';
import { formatDay, needsYear, todayIso } from '@/lib/dates';
import { T } from './kit';
import { space, useColors } from './theme';

/**
 * The goal date. Rule 7: always a range, always with the word "estimated", never a promise.
 * This is the only component that renders a goal date, so the wording cannot drift.
 */
export function DateCard({
  goalKg,
  unit,
  timeline,
  large,
}: {
  goalKg: number;
  unit: WeightUnit;
  timeline: Timeline;
  large?: boolean;
}) {
  const t = useT();
  const c = useColors();
  const withYear = needsYear(timeline.earliestDate, timeline.latestDate, todayIso());
  const from = formatDay(timeline.earliestDate, deviceLocale, withYear);
  const to = formatDay(timeline.latestDate, deviceLocale, withYear);
  return (
    <View accessible style={{ gap: space.xs }} testID="date-card">
      <T v="label" color={c.accent} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
        {t('date.estimated')}
      </T>
      <T
        v={large ? 'display' : 'title'}
        style={large ? { fontSize: 44, lineHeight: 50 } : undefined}
      >
        {displayWeight(goalKg, unit)} {unit}
      </T>
      <T v={large ? 'heading' : 'body'}>{t('date.between', { from, to })}</T>
      <T v="caption" muted>
        {t('date.weeks', { min: timeline.minWeeks, max: timeline.maxWeeks })}
      </T>
    </View>
  );
}

/** Plain-text version for sharing. Same wording rules as the card. */
export function dateSentence(
  t: ReturnType<typeof useT>,
  goalKg: number,
  unit: WeightUnit,
  timeline: Timeline,
): string {
  const withYear = needsYear(timeline.earliestDate, timeline.latestDate, todayIso());
  return t('date.sentence', {
    weight: displayWeight(goalKg, unit),
    unit,
    from: formatDay(timeline.earliestDate, deviceLocale, withYear),
    to: formatDay(timeline.latestDate, deviceLocale, withYear),
  });
}
