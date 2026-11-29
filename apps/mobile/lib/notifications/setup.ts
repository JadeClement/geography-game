import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "../api";
import { getMeta, initialize, setMeta } from "../storage/db";
import { useSettingsStore } from "../../store/settingsStore";

const PERMISSION_KEY = "worldly_notif_permission_asked";
const ANDROID_CHANNEL_ID = "default";

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: "Reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#0B1A2C",
  });
}

function isDenied(existing: Notifications.NotificationPermissionsStatus): boolean {
  if (existing.status === "denied") return true;
  return existing.ios?.status === Notifications.IosAuthorizationStatus.DENIED;
}

export async function requestPermissionIfAppropriate(): Promise<boolean> {
  await ensureAndroidChannel();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  if (isDenied(existing)) return false;

  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  await AsyncStorage.setItem(PERMISSION_KEY, "1");
  return result.granted;
}

export async function getPermissionStatus(): Promise<{
  granted: boolean;
  canAsk: boolean;
}> {
  await ensureAndroidChannel();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return { granted: true, canAsk: false };
  if (isDenied(existing)) return { granted: false, canAsk: false };
  const asked = await AsyncStorage.getItem(PERMISSION_KEY);
  return { granted: false, canAsk: asked !== "1" };
}

function getEasProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ??
    undefined
  );
}

/**
 * Fetch an Expo push token and upsert it on the server.
 * Safe to call on every authenticated launch — tokens rotate and the
 * same device can switch accounts. No-ops when permission is missing
 * or the runtime cannot issue a token (simulator / Expo Go).
 */
export async function getAndRegisterPushToken(): Promise<void> {
  await initialize();
  await ensureAndroidChannel();

  const existing = await Notifications.getPermissionsAsync();
  if (!existing.granted) return;

  const projectId = getEasProjectId();
  let token: string;
  try {
    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    token = tokenData.data;
  } catch {
    // Simulator, Expo Go (SDK 53+), or missing push credentials.
    return;
  }
  if (!token) return;

  const platform = Platform.OS === "ios" ? "ios" : "android";
  await api.registerPushToken(token, platform);
  await setMeta("expo_push_token", token);
  await setMeta("push_token_registered", "1");
}

/** Register the Expo token when OS permission is already granted. Never prompts. */
export async function registerPushIfPermitted(): Promise<void> {
  const perm = await getPermissionStatus();
  if (!perm.granted) return;
  await getAndRegisterPushToken();
}

export async function scheduleStreakReminder(
  hour: number,
  minute: number
): Promise<void> {
  if (!useSettingsStore.getState().notificationsEnabled) {
    await cancelStreakReminder();
    return;
  }

  const existing = await Notifications.getPermissionsAsync();
  if (!existing.granted) return;

  await ensureAndroidChannel();

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const already = scheduled.some(
    (n) => n.content?.data?.type === "streak_reminder"
  );
  if (already) {
    await cancelStreakReminder();
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Time for your daily review 🌍",
      body: "Keep your streak going!",
      data: { type: "streak_reminder" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

export async function cancelStreakReminder(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content?.data?.type === "streak_reminder")
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

/** Ensure a streak reminder exists when notifications are enabled and permitted. */
export async function ensureStreakReminderScheduled(): Promise<void> {
  const { notificationsEnabled, notificationHour, notificationMinute } =
    useSettingsStore.getState();
  if (!notificationsEnabled) return;

  const existing = await Notifications.getPermissionsAsync();
  if (!existing.granted) return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const hasReminder = scheduled.some(
    (n) => n.content?.data?.type === "streak_reminder"
  );
  if (hasReminder) return;

  await scheduleStreakReminder(notificationHour, notificationMinute);
}

/**
 * Call after login / app launch once the user is authenticated.
 * Re-upserts the Expo token (account switch, token rotation) and
 * keeps the local 8pm reminder in sync.
 */
export async function syncPushRegistration(): Promise<void> {
  try {
    await registerPushIfPermitted();
  } catch {
    // offline or Expo token unavailable
  }
  await ensureStreakReminderScheduled().catch(() => {});
}

/** User opted in via the post-session prompt or Settings. */
export async function enableNotificationsFromUser(): Promise<boolean> {
  const granted = await requestPermissionIfAppropriate();
  if (!granted) return false;

  useSettingsStore.getState().setNotificationsEnabled(true);
  try {
    await getAndRegisterPushToken();
  } catch {
    // Token registration can fail on simulator; local reminder may still work.
  }
  const { notificationHour, notificationMinute } = useSettingsStore.getState();
  await scheduleStreakReminder(notificationHour, notificationMinute);
  return true;
}

export async function disableNotificationsFromUser(): Promise<void> {
  useSettingsStore.getState().setNotificationsEnabled(false);
  await cancelStreakReminder();
}
