import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { T } from './kit';
import { useColors } from './theme';

/** Calories-left ring for the Today screen. */
export function Ring({
  eaten,
  target,
  label,
  sub,
}: {
  eaten: number;
  target: number;
  label: string;
  sub: string;
}) {
  const c = useColors();
  const size = 220;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = target > 0 ? Math.min(1, eaten / target) : 0;
  const over = eaten > target;
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${sub}`}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
      }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={c.sunken}
          strokeWidth={stroke}
          fill="none"
        />
        {progress > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={over ? c.warn : c.accent}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference * progress} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <T v="display">{label}</T>
      <T muted>{sub}</T>
    </View>
  );
}

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * Simple weight line chart: solid for measured or planned points, dashed towards the goal.
 * `goalY` draws the goal line.
 */
export function WeightChart({
  points,
  projected = [],
  goalY,
  height = 160,
  width = 320,
}: {
  points: ChartPoint[];
  projected?: ChartPoint[];
  goalY?: number;
  height?: number;
  width?: number;
}) {
  const c = useColors();
  const all = [...points, ...projected];
  if (all.length < 2) return <View style={{ height }} />;
  const pad = 12;
  const xs = all.map((p) => p.x);
  const ys = [...all.map((p) => p.y), ...(goalY === undefined ? [] : [goalY])];
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys) - 0.5, Math.max(...ys) + 0.5];
  const sx = (x: number) => pad + ((x - minX) / (maxX - minX || 1)) * (width - pad * 2);
  const sy = (y: number) => pad + (1 - (y - minY) / (maxY - minY || 1)) * (height - pad * 2);
  const path = (list: ChartPoint[]) =>
    list.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {goalY !== undefined ? (
        <Line
          x1={pad}
          x2={width - pad}
          y1={sy(goalY)}
          y2={sy(goalY)}
          stroke={c.border}
          strokeWidth={1.5}
          strokeDasharray="4 6"
        />
      ) : null}
      {projected.length > 1 ? (
        <Path
          d={path(projected)}
          stroke={c.accent}
          strokeWidth={2.5}
          strokeDasharray="2 7"
          strokeLinecap="round"
          fill="none"
          opacity={0.7}
        />
      ) : null}
      {points.length > 1 ? (
        <Path
          d={path(points)}
          stroke={c.accent}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : null}
      {last ? (
        <Circle
          cx={sx(last.x)}
          cy={sy(last.y)}
          r={6}
          fill={c.accent}
          stroke={c.surface}
          strokeWidth={3}
        />
      ) : null}
    </Svg>
  );
}
