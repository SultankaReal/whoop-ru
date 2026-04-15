import React from "react";
import { View, Text, StyleSheet } from "react-native";

interface ScoreCardProps {
  title: string;
  value: string;
  subtitle: string;
  color: string;
  icon: string;
}

export function ScoreCard({ title, value, subtitle, color, icon }: ScoreCardProps) {
  return (
    <View style={[styles.card, { borderColor: color + "33" }]}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.valueRow}>
        <Text style={[styles.value, { color }]}>{value}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  icon: { fontSize: 20, marginBottom: 8 },
  title: { color: "#6b7280", fontSize: 12, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  valueRow: { flexDirection: "row", alignItems: "baseline", marginTop: 8, gap: 2 },
  value: { fontSize: 32, fontWeight: "800" },
  subtitle: { fontSize: 14, color: "#6b7280", marginBottom: 2 },
});
