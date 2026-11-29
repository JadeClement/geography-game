import * as Notifications from "expo-notifications";
import { router } from "expo-router";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let lastHandledResponseId: string | null = null;
let handlersReady = false;

function routeFromNotificationType(type: unknown): void {
  if (type === "streak_reminder") {
    router.push("/(tabs)/");
  } else if (type === "friend_overtake") {
    router.push("/(tabs)/friends");
  } else if (type === "streak_milestone") {
    router.push("/(tabs)/mastery");
  }
}

function handleNotificationResponse(
  response: Notifications.NotificationResponse | null
): void {
  if (!response) return;
  const id = response.notification.request.identifier;
  if (id && id === lastHandledResponseId) return;
  lastHandledResponseId = id;
  routeFromNotificationType(response.notification.request.content.data?.type);
}

export function setupNotificationHandlers(): void {
  if (handlersReady) return;
  handlersReady = true;

  Notifications.addNotificationReceivedListener(() => {
    // Foreground: system banner via handler above
  });

  Notifications.addNotificationResponseReceivedListener((response) => {
    handleNotificationResponse(response);
  });

  // Cold start: the listener above misses the tap that launched the app.
  Notifications.getLastNotificationResponseAsync()
    .then(handleNotificationResponse)
    .catch(() => {});
}
