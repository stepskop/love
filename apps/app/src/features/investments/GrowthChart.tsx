import type { Projection } from '@love/core';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { makeStyles, space, Text, useTheme } from '../../ui';

const HEIGHT = { wide: 270, narrow: 210 };
const LINE = 2.5;

interface GrowthChartProps {
  points: Projection['points'];
  goal: number;
  /** "Goal €100 000" */
  goalText: string;
  /** For screen readers. */
  label: string;
}

/** From today to the goal date: the plan, the long-term range, what is paid in, and the goal. */
export function GrowthChart({ points, goal, goalText, label }: GrowthChartProps) {
  const styles = useStyles();
  return (
    <View role="img" aria-label={label} style={styles.chart}>
      <GrowthCurves points={points} goal={goal} height={HEIGHT}>
        {(above) => (
          <View style={[styles.goal, { bottom: above }]}>
            <Text type="small" strong>
              {goalText}
            </Text>
          </View>
        )}
      </GrowthCurves>
    </View>
  );
}

interface GrowthCurvesProps {
  points: Projection['points'];
  goal?: number;
  height: { wide: number; narrow: number };
  /** Gets how high the goal is. */
  children?(above: number): ReactNode;
}

/** Only the lines. */
export function GrowthCurves({ points, goal, height: heights, children }: GrowthCurvesProps) {
  const { wide, colors, scale } = useTheme();
  const [width, setWidth] = useState(0);
  const height = (wide ? heights.wide : heights.narrow) * scale;
  const top = Math.max((goal ?? 0) * 1.1, ...points.flatMap(({ value, high, paid }) => [value, high, paid]), 1) * 1.02;
  const y = (amount: number) => height - (amount / top) * height;
  const along = (name: keyof (typeof points)[number]) => points.map((point, i) => `${((i / (points.length - 1)) * width).toFixed(1)} ${y(point[name]).toFixed(1)}`);
  const line = (name: keyof (typeof points)[number]) => `M${along(name).join(' L')}`;
  return (
    <View style={{ height }} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={height} aria-hidden>
          <Path d={`${line('high')} L${along('low').reverse().join(' L')} Z`} fill={colors.chartBand} />
          <Path d={line('paid')} fill="none" stroke={colors.chartPaid} strokeWidth={LINE} />
          {goal !== undefined && <Line x1={0} x2={width} y1={y(goal)} y2={y(goal)} stroke={colors.inkMuted} strokeWidth={2} strokeDasharray="2 3" />}
          <Path d={line('value')} fill="none" stroke={colors.chartPlan} strokeWidth={LINE} strokeDasharray="6 5" />
        </Svg>
      )}
      {goal !== undefined && children?.(height - y(goal))}
    </View>
  );
}

/** How a line or an area looks in the chart, beside its name. */
export function Key({ of }: { of: 'plan' | 'range' | 'paid' }) {
  const styles = useStyles();
  return <View style={[styles.key, styles[of]]} />;
}

const useStyles = makeStyles(({ colors }) => ({
  chart: { borderBottomWidth: 1, borderColor: colors.controlEdge },
  goal: { position: 'absolute', left: 0, paddingBottom: space[4] },
  key: { width: space[16] },
  plan: { borderTopWidth: 3, borderStyle: 'dashed', borderColor: colors.chartPlan },
  range: { height: space[14], borderRadius: 3, backgroundColor: colors.chartBand },
  paid: { height: 3, borderRadius: 2, backgroundColor: colors.chartPaid },
}));
