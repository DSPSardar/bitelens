import { Image } from 'expo-image';
import { View } from 'react-native';
import { T } from './kit';
import { radius, useColors } from './theme';

/**
 * Food photo with a calm placeholder until real photography is supplied.
 * The design calls for real food photos, not illustrations; see docs/RELEASE.md.
 */
export function PhotoSlot({
  uri,
  label,
  height = 180,
}: {
  uri?: string | null | undefined;
  label: string;
  height?: number;
}) {
  const c = useColors();
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={label}
        contentFit="cover"
        style={{ height, borderRadius: radius.lg, backgroundColor: c.sunken }}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        height,
        borderRadius: radius.lg,
        backgroundColor: c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <T v="caption" color={c.accent} center>
        {label}
      </T>
    </View>
  );
}
