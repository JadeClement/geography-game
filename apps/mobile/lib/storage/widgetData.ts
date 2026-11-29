import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const STORAGE_KEY = "worldly_widget_data";

export type WidgetData = {
  streak: number;
  dueCount: number;
  worldlyPercent: number;
  updatedAt: number;
};

/**
 * Persist widget snapshot and push it to the iOS home-screen StreakWidget.
 *
 * App Group + native widget target come from the `expo-widgets` config plugin
 * (`group.app.beworldly.app`). Requires a development / production build —
 * not available in Expo Go.
 */
export async function writeWidgetData(data: WidgetData): Promise<void> {
  try {
    const payload: WidgetData = {
      streak: data.streak ?? 0,
      dueCount: data.dueCount ?? 0,
      worldlyPercent: data.worldlyPercent ?? 0,
      updatedAt: data.updatedAt ?? Date.now(),
    };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    await pushStreakWidget(payload.streak);
  } catch {
    // widget write must never break gameplay
  }
}

export async function readWidgetData(): Promise<WidgetData | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WidgetData;
  } catch {
    return null;
  }
}

async function pushStreakWidget(streak: number): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    // Dynamic import so Android / web never load the iOS-only module graph.
    const { default: StreakWidget } = await import(
      "../../widgets/StreakWidget"
    );
    StreakWidget.updateSnapshot({ streak });
    StreakWidget.reload();
  } catch {
    // Native module missing (Expo Go / pre-rebuild) — ignore.
  }
}
