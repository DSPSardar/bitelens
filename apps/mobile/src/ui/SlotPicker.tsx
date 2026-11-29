import { MEAL_TYPES, type MealType } from '@bitelens/core';
import { Pressable, View } from 'react-native';
import { useT } from '@/i18n';
import { T } from './kit';
import { TOUCH, radius, space, useColors } from './theme';

/** Which meal of the day a logged item belongs to. */
export function SlotPicker({
  value,
  onChange,
}: {
  value: MealType;
  onChange: (slot: MealType) => void;
}) {
  const t = useT();
  const c = useColors();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}
    >
      {MEAL_TYPES.map((slot) => (
        <Pressable
          key={slot}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === slot }}
          onPress={() => onChange(slot)}
          style={{
            minHeight: TOUCH,
            paddingHorizontal: space.md,
            justifyContent: 'center',
            borderRadius: radius.pill,
            backgroundColor: value === slot ? c.accent : c.sunken,
          }}
        >
          <T v="label" color={value === slot ? c.onAccent : c.muted}>
            {t(`meal.${slot}`)}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

/** A sensible default from the time of day. */
export function slotForNow(now: Date = new Date()): MealType {
  const hour = now.getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 18) return 'snack';
  return 'dinner';
}
