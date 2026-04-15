/**
 * Recovery Ring — SVG ring showing the recovery score (0–100).
 * Colors: 🟢 67–100, 🟡 34–66, 🔴 0–33
 */

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";

interface RecoveryRingProps {
  score: number | null;
  size?: number;
}

const RADIUS = 80;
const STROKE = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function scoreColor(score: number | null): string {
  if (score === null) return "#374151";
  if (score >= 67) return "#22c55e"; // green-500
  if (score >= 34) return "#eab308"; // yellow-500
  return "#ef4444"; // red-500
}

export function RecoveryRing({ score, size = 200 }: RecoveryRingProps) {
  const progress = score !== null ? Math.max(0, Math.min(100, score)) / 100 : 0;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const color = scoreColor(score);

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox={`0 0 ${(RADIUS + STROKE) * 2} ${(RADIUS + STROKE) * 2}`}>
        {/* Track */}
        <Circle
          cx={RADIUS + STROKE}
          cy={RADIUS + STROKE}
          r={RADIUS}
          stroke="#1f2937"
          strokeWidth={STROKE}
          fill="none"
        />
        {/* Progress */}
        <Circle
          cx={RADIUS + STROKE}
          cy={RADIUS + STROKE}
          r={RADIUS}
          stroke={color}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${RADIUS + STROKE} ${RADIUS + STROKE})`}
        />
      </Svg>
      {/* Score text overlay */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.centerContent}>
          <Text style={[styles.scoreText, { color }]}>
            {score !== null ? Math.round(score) : "—"}
          </Text>
          <Text style={styles.percentText}>{score !== null ? "%" : ""}</Text>
          <Text style={styles.label}>Восстановление</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreText: { fontSize: 48, fontWeight: "900", letterSpacing: -2 },
  percentText: { fontSize: 18, color: "#9ca3af", marginTop: -8 },
  label: { fontSize: 12, color: "#6b7280", marginTop: 4, textTransform: "uppercase", letterSpacing: 1 },
});
