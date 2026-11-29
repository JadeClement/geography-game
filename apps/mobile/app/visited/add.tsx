import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import countriesManifest from "../../assets/data/countries.json";
import { Colors, Font, Spacing } from "../../constants/theme";
import { addManualVisitedCountry } from "../../lib/visited/sync";
import { useVisitedStore } from "../../store/visitedStore";

const ALL_COUNTRIES = ((countriesManifest as any).countries || [])
  .filter((c: any) => c.enabled)
  .map((c: any) => ({ iso3: c.iso3 as string, name: c.name as string }))
  .sort((a: any, b: any) => a.name.localeCompare(b.name));

export default function AddVisitedCountryScreen() {
  const [query, setQuery] = useState("");
  const visited = useVisitedStore((s) => s.visited);
  const [pending, setPending] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter((c: { iso3: string; name: string }) =>
      c.name.toLowerCase().includes(q)
    );
  }, [query]);

  async function toggle(iso3: string) {
    if (visited[iso3] || pending.has(iso3)) return;
    setPending((prev) => new Set(prev).add(iso3));
    try {
      await addManualVisitedCountry(iso3);
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(iso3);
        return next;
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Add a country</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search countries"
        placeholderTextColor={Colors.text.tertiary}
        style={styles.search}
      />
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.iso3}
        contentContainerStyle={{ paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xl }}
        renderItem={({ item }) => {
          const isVisited = Boolean(visited[item.iso3]);
          const isPending = pending.has(item.iso3);
          return (
            <Pressable
              style={styles.row}
              onPress={() => toggle(item.iso3)}
              disabled={isVisited || isPending}
            >
              <Text style={styles.rowText}>{item.name}</Text>
              <Text style={styles.rowCheck}>
                {isVisited ? "✓" : isPending ? "…" : ""}
              </Text>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background.primary },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  title: { color: Colors.text.primary, fontSize: Font.xl, fontWeight: "800" },
  done: { color: Colors.brand.teal, fontWeight: "700" },
  search: {
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    backgroundColor: Colors.background.card,
    borderRadius: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    color: Colors.text.primary,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.subtle,
  },
  rowText: { color: Colors.text.primary, fontSize: Font.base },
  rowCheck: { color: Colors.brand.teal, fontSize: Font.md, fontWeight: "700" },
});
