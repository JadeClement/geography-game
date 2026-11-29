import { StyleSheet, Text, View } from "react-native";
import { formatElapsedTime } from "@worldly/core/time";
import { Colors, Font, Spacing } from "../../constants/theme";
import { ProgressBar } from "./ProgressBar";
import {
  ControlButton,
  PauseIcon,
  PlayIcon,
  SpeakerIcon,
  StopIcon,
} from "./ControlIcons";

type Props = {
  elapsedMs: number;
  correct: number;
  incorrect: number;
  total: number;
  progress: number;
  paused: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onTogglePause: () => void;
  onStop: () => void;
};

/**
 * Mobile play chrome — mirrors web `gameHeaderRightMobilePlay`:
 * controls | centered timer | ✓/✗ + progress.
 */
export function SessionHeader({
  elapsedMs,
  correct,
  incorrect,
  total,
  progress,
  paused,
  soundEnabled,
  onToggleSound,
  onTogglePause,
  onStop,
}: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.controls}>
        <ControlButton
          label={soundEnabled ? "Mute sounds" : "Unmute sounds"}
          onPress={onToggleSound}
        >
          <SpeakerIcon muted={!soundEnabled} />
        </ControlButton>
        <ControlButton
          label={paused ? "Resume game" : "Pause game"}
          onPress={onTogglePause}
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
        </ControlButton>
        <ControlButton label="Stop game" onPress={onStop} danger>
          <StopIcon />
        </ControlButton>
      </View>

      <Text style={styles.timer} accessibilityLabel={`Elapsed ${formatElapsedTime(elapsedMs)}`}>
        {formatElapsedTime(elapsedMs)}
      </Text>

      <View style={styles.stats}>
        <Text style={styles.correct}>
          ✓ {correct}/{total}
        </Text>
        <Text style={styles.incorrect}>
          ✗ {incorrect}/{total}
        </Text>
        <ProgressBar progress={progress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border.subtle,
    backgroundColor: Colors.background.primary,
    gap: Spacing.sm,
  },
  controls: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timer: {
    flexShrink: 0,
    color: Colors.text.secondary,
    fontSize: Font.sm,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 40,
    textAlign: "center",
  },
  stats: {
    flex: 1,
    alignItems: "flex-end",
    gap: 2,
  },
  correct: {
    color: Colors.status.correct,
    fontSize: Font.xs,
    fontWeight: "700",
  },
  incorrect: {
    color: Colors.brand.amber,
    fontSize: Font.xs,
    fontWeight: "700",
  },
});
