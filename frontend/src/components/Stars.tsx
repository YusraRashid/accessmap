import React from "react";
import { View, TouchableOpacity, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/theme";

interface StarsProps {
  value: number;
  onChange?: (n: number) => void;
  size?: number;
  readOnly?: boolean;
  testIDPrefix?: string;
  showLabel?: boolean;
}

export function Stars({
  value,
  onChange,
  size = 32,
  readOnly = false,
  testIDPrefix = "star",
  showLabel = false,
}: StarsProps) {
  return (
    <View style={styles.row} accessibilityRole="adjustable" accessibilityLabel={`Rating: ${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= value;
        const Component = readOnly ? View : TouchableOpacity;
        return (
          <Component
            key={n}
            onPress={readOnly ? undefined : () => onChange?.(n)}
            style={styles.starBtn}
            testID={`${testIDPrefix}-${n}`}
            accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`}
            accessibilityRole={readOnly ? undefined : "button"}
            hitSlop={8}
          >
            <Ionicons
              name={filled ? "star" : "star-outline"}
              size={size}
              color={filled ? colors.star : colors.starInactive}
            />
          </Component>
        );
      })}
      {showLabel && value > 0 && (
        <Text style={styles.label}>{value.toFixed(1)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  starBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: "600",
    color: colors.textSecondary,
  },
});
