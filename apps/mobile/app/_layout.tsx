import "react-native-gesture-handler";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Colors } from "../constants/theme";
import { AuthProvider, useAuth } from "../lib/auth/context";
import { setupNotificationHandlers } from "../lib/notifications/handlers";
import {
  ensureStreakReminderScheduled,
  syncPushRegistration,
} from "../lib/notifications/setup";
import {
  cacheCountriesFromJSON,
  getMeta,
  getPendingAnswers,
  initialize,
  markAnswerSynced,
} from "../lib/storage/db";
import { writeWidgetData } from "../lib/storage/widgetData";
import { api } from "../lib/api";
import countriesManifest from "../assets/data/countries.json";
import { DEFAULT_LEARN_LEVEL } from "@worldly/constants";
import { computeWorldlyScoreFromMastery } from "@worldly/core/worldlyScore";
import { useSettingsStore } from "../store/settingsStore";

// Register the home-screen widget with the native module (iOS only).
// Missing native module = this JS ship is newer than the installed binary;
// ignore until the next native rebuild that includes expo-widgets.
if (Platform.OS === "ios") {
  try {
    require("../widgets/StreakWidget");
  } catch {
    // Expo Go / outdated dev client — widget registration skipped
  }
}

function RootNavigator() {
  const { isLoading, isAuthenticated } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    setupNotificationHandlers();
    ensureStreakReminderScheduled().catch(() => {});
  }, []);

  useEffect(() => {
    // Re-check reminder when notification preference becomes available after hydrate
    try {
      const unsub = useSettingsStore.persist.onFinishHydration(() => {
        ensureStreakReminderScheduled().catch(() => {});
      });
      if (useSettingsStore.persist.hasHydrated?.()) {
        ensureStreakReminderScheduled().catch(() => {});
      }
      return typeof unsub === "function" ? unsub : undefined;
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    const root = segments[0];
    // During stack transitions segments can briefly be empty — don't redirect then.
    if (root == null) return;
    const inAuth = root === "(auth)";
    if (!isAuthenticated && !inAuth) {
      router.replace("/(auth)/login");
    } else if (isAuthenticated && inAuth) {
      router.replace("/(tabs)");
    }
  }, [isLoading, isAuthenticated, segments, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      await initialize();
      const cachedAt = await getMeta("countries_cached_at");
      const week = 7 * 24 * 60 * 60 * 1000;
      if (!cachedAt || Date.now() - Number(cachedAt) > week) {
        await cacheCountriesFromJSON(
          (countriesManifest as any).countries || []
        );
      }

      await syncPushRegistration();

      try {
        const pending = await getPendingAnswers();
        for (const row of pending) {
          await api.recordCountryStat({
            countryId: row.country_id,
            mode: row.mode,
            level: row.level,
            outcome: row.outcome,
            responseTimeMs: row.response_time_ms,
            gameType: row.game_type,
            learnModeMultiplier: row.learn_mode_multiplier,
          });
          await markAnswerSynced(row.id);
        }
      } catch {
        // offline — keep pending
      }

      try {
        const [mastery, weak, streak] = await Promise.all([
          api.getAllMastery(),
          api.getWeakCountries("countries", DEFAULT_LEARN_LEVEL, "world"),
          api.getStreak(),
        ]);
        const ids = ((countriesManifest as any).countries || [])
          .filter((c: any) => c.enabled)
          .map((c: any) => c.iso3);
        const score = computeWorldlyScoreFromMastery(mastery.mastery, ids);
        await writeWidgetData({
          streak: streak.currentStreak ?? 0,
          dueCount: weak.weakCount ?? weak.stats?.length ?? 0,
          worldlyPercent: score.percent,
          updatedAt: Date.now(),
        });
      } catch {
        // offline
      }
    })();
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Colors.background.primary,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={Colors.brand.teal} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.background.primary },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="explore" />
        <Stack.Screen name="go" />
        <Stack.Screen name="game/session" />
        <Stack.Screen name="profile/index" options={{ presentation: "modal" }} />
        <Stack.Screen name="visited" options={{ presentation: "modal" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
