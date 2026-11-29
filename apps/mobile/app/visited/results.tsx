import { router } from "expo-router";
import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import countriesManifest from "../../assets/data/countries.json";
import { Button } from "../../components/ui/Button";
import { Colors, Font, Radius, Spacing } from "../../constants/theme";
import { confirmPendingCountry, dismissPendingCountry } from "../../lib/visited/sync";
import { useVisitedStore, type VisitedEntry } from "../../store/visitedStore";

const nameById = new Map<string, string>(
  ((countriesManifest as any).countries || []).map((c: any) => [c.iso3, c.name])
);

function countryName(id: string) {
  return nameById.get(id) ?? id;
}

function ConfirmedRow({ entry }: { entry: VisitedEntry }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowText}>{countryName(entry.countryId)}</Text>
      <Text style={styles.rowMeta}>
        {entry.source === "manual" ? "Added manually" : "From your photos"}
      </Text>
    </View>
  );
}

function PendingRow({ entry }: { entry: VisitedEntry }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowText}>{countryName(entry.countryId)}</Text>
      <View style={styles.pendingActions}>
        <Pressable
          style={styles.dismissBtn}
          onPress={() => dismissPendingCountry(entry.countryId)}
        >
          <Text style={styles.dismissText}>No</Text>
        </Pressable>
        <Pressable
          style={styles.confirmBtn}
          onPress={() => confirmPendingCountry(entry.countryId)}
        >
          <Text style={styles.confirmText}>Yes, I've been</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function VisitedResultsScreen() {
  const visited = useVisitedStore((s) => s.visited);
  const pendingReview = useVisitedStore((s) => s.pendingReview);

  const confirmedList = useMemo(
    () =>
      Object.values(visited).sort((a, b) =>
        countryName(a.countryId).localeCompare(countryName(b.countryId))
      ),
    [visited]
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {confirmedList.length} {confirmedList.length === 1 ? "country" : "countries"} visited
        </Text>
      </View>

      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.xl, gap: Spacing.xl }}
        data={[{ key: "confirmed" }, { key: "pending" }]}
        renderItem={({ item }) => {
          if (item.key === "pending" && pendingReview.length > 0) {
            return (
              <View>
                <Text style={styles.sectionLabel}>Did you visit these too?</Text>
                {pendingReview.map((entry) => (
                  <PendingRow key={entry.countryId} entry={entry} />
                ))}
              </View>
            );
          }
          if (item.key === "confirmed") {
            return (
              <View>
                <Text style={styles.sectionLabel}>Confirmed</Text>
                {confirmedList.length === 0 ? (
                  <Text style={styles.empty}>Nothing confirmed yet.</Text>
                ) : (
                  confirmedList.map((entry) => (
                    <ConfirmedRow key={entry.countryId} entry={entry} />
                  ))
                )}
              </View>
            );
          }
          return null;
        }}
        keyExtractor={(item) => item.key}
      />

      <View style={styles.footer}>
        <Button
          title="Add a country manually"
          variant="outline"
          onPress={() => router.push("/visited/add")}
        />
        <Button
          title="Done"
          style={{ marginTop: Spacing.sm }}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/(tabs)/mastery")
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background.primary },
  header: { padding: Spacing.xl, paddingBottom: 0 },
  title: { color: Colors.text.primary, fontSize: Font.xl, fontWeight: "800" },
  sectionLabel: {
    color: Colors.text.secondary,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  empty: { color: Colors.text.tertiary },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.subtle,
  },
  rowText: { color: Colors.text.primary, fontSize: Font.base },
  rowMeta: { color: Colors.text.tertiary, fontSize: Font.xs },
  pendingActions: { flexDirection: "row", gap: Spacing.sm },
  dismissBtn: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.background.card,
  },
  dismissText: { color: Colors.text.secondary, fontWeight: "600" },
  confirmBtn: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.brand.teal,
  },
  confirmText: { color: Colors.background.primary, fontWeight: "700" },
  footer: { padding: Spacing.xl, paddingTop: 0 },
});
