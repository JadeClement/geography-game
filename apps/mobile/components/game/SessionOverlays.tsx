import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Colors, Font, Radius, Spacing } from "../../constants/theme";
import { Button } from "../ui/Button";

type PauseProps = {
  visible: boolean;
  onResume: () => void;
  onLeave: () => void;
};

export function PauseOverlay({ visible, onResume, onLeave }: PauseProps) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Paused</Text>
          <Text style={styles.body}>The game is paused. Do you want to resume?</Text>
          <Button title="Resume" onPress={onResume} />
          <Pressable onPress={onLeave} style={styles.leave}>
            <Text style={styles.leaveText}>Leave game</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

type StopProps = {
  visible: boolean;
  onStay: () => void;
  onConfirm: () => void;
};

export function StopConfirmOverlay({ visible, onStay, onConfirm }: StopProps) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Leave game?</Text>
          <Text style={styles.body}>
            Are you sure you want to leave? Your progress in this game will be
            lost.
          </Text>
          <Button title="Keep playing" onPress={onStay} />
          <Pressable onPress={onConfirm} style={styles.leave}>
            <Text style={styles.leaveText}>Leave</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.background.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: Colors.background.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    color: Colors.text.primary,
    fontSize: Font.lg,
    fontWeight: "800",
    textAlign: "center",
  },
  body: {
    color: Colors.text.secondary,
    fontSize: Font.base,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  leave: {
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  leaveText: {
    color: Colors.status.incorrect,
    fontWeight: "700",
    fontSize: Font.base,
  },
});
