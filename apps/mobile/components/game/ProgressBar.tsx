import { StyleSheet, View } from "react-native";
import { Colors, Radius } from "../../constants/theme";

type Props = {
  progress: number; // 0–1
  width?: number;
};

export function ProgressBar({ progress, width = 76 }: Props) {
  const pct = Math.max(0, Math.min(1, progress)) * 100;
  return (
    <View style={[styles.track, { width }]} accessibilityRole="progressbar">
      <View style={[styles.fill, { width: `${pct}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 5.5,
    borderRadius: Radius.full,
    backgroundColor: Colors.background.secondary,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: Radius.full,
    backgroundColor: Colors.brand.teal,
  },
});
