import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { Colors, Font, Spacing } from "../../constants/theme";
import {
  getPhotoPermissionStatus,
  presentLimitedLibraryPicker,
  requestPhotoPermission,
} from "../../lib/visited/permissions";
import { scanPhotoLibraryForVisitedCountries } from "../../lib/visited/scan";
import { syncScanResults } from "../../lib/visited/sync";
import { useVisitedStore } from "../../store/visitedStore";

type Stage = "explainer" | "scanning" | "denied";

export default function VisitedScanScreen() {
  const lastScanAt = useVisitedStore((s) => s.lastScanAt);
  const [stage, setStage] = useState<Stage>("explainer");
  const [photosProcessed, setPhotosProcessed] = useState(0);
  const [limited, setLimited] = useState(false);

  async function start() {
    const existing = await getPhotoPermissionStatus();
    let perm = existing;
    if (!existing.granted) {
      perm = await requestPhotoPermission();
    }

    if (!perm.granted) {
      setStage("denied");
      return;
    }

    setLimited(perm.accessPrivileges === "limited");
    setStage("scanning");

    try {
      const result = await scanPhotoLibraryForVisitedCountries(
        lastScanAt ?? undefined,
        (progress) => setPhotosProcessed(progress.photosProcessed)
      );
      await syncScanResults([...result.confirmed, ...result.pendingReview]);
    } finally {
      router.replace("/visited/results");
    }
  }

  if (stage === "scanning") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={Colors.brand.teal} size="large" />
          <Text style={styles.progress}>
            Scanning your photos… {photosProcessed.toLocaleString()} checked
          </Text>
          <Text style={styles.sub}>This can take a minute for large libraries.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (stage === "denied") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.title}>Photo access is off</Text>
          <Text style={styles.sub}>
            Worldly can't scan your photos without permission. You can turn it on in
            Settings, or add countries you've visited manually instead.
          </Text>
          <Button
            title="Open Settings"
            style={{ marginTop: Spacing.xl }}
            onPress={() => Linking.openSettings()}
          />
          <Button
            title="Add manually instead"
            variant="outline"
            style={{ marginTop: Spacing.md }}
            onPress={() => router.replace("/visited/add")}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.wrap}>
        <Text style={styles.title}>Find where you've been</Text>
        <Text style={styles.body}>
          Worldly can scan your photo library to find countries your geotagged
          photos were taken in.
        </Text>
        <View style={styles.card}>
          <Text style={styles.cardLine}>• Everything happens on your device.</Text>
          <Text style={styles.cardLine}>• Nothing is uploaded — no photos, no locations.</Text>
          <Text style={styles.cardLine}>
            • Only a country code and date ever sync, so we can show it on your map.
          </Text>
        </View>
        {limited ? (
          <Button
            title="Choose more photos to include"
            variant="outline"
            style={{ marginTop: Spacing.lg }}
            onPress={presentLimitedLibraryPicker}
          />
        ) : null}
        <Button title="Scan my photos" style={{ marginTop: Spacing.xl }} onPress={start} />
        <Button
          title="Add a country manually instead"
          variant="outline"
          style={{ marginTop: Spacing.md }}
          onPress={() => router.replace("/visited/add")}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background.primary },
  wrap: { flex: 1, padding: Spacing.xl, justifyContent: "center" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  title: {
    color: Colors.text.primary,
    fontSize: Font.xl,
    fontWeight: "800",
    marginBottom: Spacing.md,
    textAlign: "center",
  },
  body: { color: Colors.text.secondary, marginBottom: Spacing.lg },
  card: {
    backgroundColor: Colors.background.card,
    borderRadius: 16,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  cardLine: { color: Colors.text.secondary },
  progress: {
    color: Colors.text.primary,
    fontSize: Font.md,
    fontWeight: "700",
    marginTop: Spacing.lg,
    textAlign: "center",
  },
  sub: { color: Colors.text.secondary, marginTop: Spacing.sm, textAlign: "center" },
});
