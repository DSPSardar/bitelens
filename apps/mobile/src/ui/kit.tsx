import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TOUCH, radius, space, useColors } from './theme';

// Logical properties (start/end, textAlign 'auto' via writingDirection) keep layouts RTL-ready.

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
const type: Record<
  Variant,
  { fontSize: number; lineHeight: number; fontWeight: '400' | '600' | '700' }
> = {
  display: { fontSize: 56, lineHeight: 60, fontWeight: '700' },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
};

export function T({
  v = 'body',
  muted,
  color,
  center,
  style,
  ...rest
}: TextProps & { v?: Variant; muted?: boolean; color?: string; center?: boolean }) {
  const c = useColors();
  return (
    <Text
      {...rest}
      style={[
        type[v],
        { color: color ?? (muted ? c.muted : c.text), fontVariant: ['tabular-nums'] },
        center ? { textAlign: 'center' } : null,
        style,
      ]}
    />
  );
}

export function Screen({
  children,
  scroll = true,
  footer,
  padded = true,
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  padded?: boolean;
}) {
  const c = useColors();
  const body = padded ? { padding: space.lg, gap: space.md } : undefined;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.column}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[body, { flexGrow: 1 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, body]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  testID,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const bg = kind === 'primary' ? c.accent : kind === 'secondary' ? c.accentSoft : 'transparent';
  const fg = kind === 'primary' ? c.onAccent : kind === 'danger' ? c.danger : c.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'danger' ? { borderWidth: 1, borderColor: c.danger } : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <T v="label" color={fg} style={{ fontSize: 17 }}>
          {label}
        </T>
      )}
    </Pressable>
  );
}

export function Card({
  children,
  style,
  soft,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  soft?: boolean;
  testID?: string;
}) {
  const c = useColors();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: soft ? c.accentSoft : c.surface,
          borderColor: soft ? 'transparent' : c.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A selectable row, used for single- and multi-choice questions. */
export function Choice({
  label,
  hint,
  selected,
  onPress,
  testID,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={onPress}
      style={[
        styles.choice,
        {
          backgroundColor: selected ? c.accentSoft : c.surface,
          borderColor: selected ? c.accent : c.border,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <T v="label" style={{ fontSize: 17 }}>
          {label}
        </T>
        {hint ? (
          <T v="caption" muted>
            {hint}
          </T>
        ) : null}
      </View>
      <View
        style={[
          styles.dot,
          {
            borderColor: selected ? c.accent : c.border,
            backgroundColor: selected ? c.accent : 'transparent',
          },
        ]}
      />
    </Pressable>
  );
}

export function Field({
  label,
  suffix,
  ...rest
}: TextInputProps & { label: string; suffix?: string | undefined }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs, flex: 1 }}>
      <T v="caption" muted>
        {label}
      </T>
      <View style={[styles.field, { borderColor: c.border, backgroundColor: c.surface }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          {...rest}
          style={[styles.input, { color: c.text }]}
        />
        {suffix ? <T muted>{suffix}</T> : null}
      </View>
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const c = useColors();
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.track, { backgroundColor: c.sunken }]}
    >
      <View
        style={{
          width: `${pct}%`,
          backgroundColor: c.accent,
          height: '100%',
          borderRadius: radius.pill,
        }}
      />
    </View>
  );
}

/** Small rounded label, e.g. "estimate" or "Dietitian reviewed". */
export function Tag({
  label,
  tone = 'accent',
}: {
  label: string;
  tone?: 'accent' | 'warn' | 'neutral';
}) {
  const c = useColors();
  const bg = tone === 'accent' ? c.accentSoft : tone === 'warn' ? c.warnSoft : c.sunken;
  const fg = tone === 'accent' ? c.accent : tone === 'warn' ? c.warn : c.muted;
  return (
    <View
      style={{
        backgroundColor: bg,
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 3,
        alignSelf: 'flex-start',
      }}
    >
      <T v="caption" color={fg} style={{ fontWeight: '600' }}>
        {label}
      </T>
    </View>
  );
}

export function Notice({
  children,
  tone = 'warn',
}: {
  children: ReactNode;
  tone?: 'warn' | 'accent';
}) {
  const c = useColors();
  return (
    <View
      style={{
        backgroundColor: tone === 'warn' ? c.warnSoft : c.accentSoft,
        borderRadius: radius.md,
        padding: space.md,
      }}
    >
      <T color={tone === 'warn' ? c.warn : c.text}>{children}</T>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>
      {children}
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}
    >
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    paddingTop: space.sm,
    gap: space.sm,
  },
  button: {
    minHeight: 54,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: space.sm },
  choice: {
    minHeight: 64,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  field: {
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  input: { flex: 1, fontSize: 22, fontWeight: '600', minHeight: TOUCH, paddingVertical: 8 },
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
});
