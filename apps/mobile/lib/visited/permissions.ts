import AsyncStorage from "@react-native-async-storage/async-storage";
import * as MediaLibrary from "expo-media-library";

const EXPLAINER_SEEN_KEY = "worldly_photo_explainer_seen";

export type PhotoPermissionState = {
  granted: boolean;
  canAskAgain: boolean;
  /** 'all' | 'limited' | 'none' — 'limited' means the scan can only see the photos the user picked. */
  accessPrivileges: "all" | "limited" | "none";
};

function toState(response: MediaLibrary.PermissionResponse): PhotoPermissionState {
  return {
    granted: response.granted,
    canAskAgain: response.canAskAgain,
    accessPrivileges: response.accessPrivileges ?? (response.granted ? "all" : "none"),
  };
}

export async function getPhotoPermissionStatus(): Promise<PhotoPermissionState> {
  const existing = await MediaLibrary.getPermissionsAsync(false, ["photo"]);
  return toState(existing);
}

/**
 * Shows the OS permission prompt. Only call this from the in-app explainer
 * screen (Step 3.1) — never on cold start — so the user has already read
 * that the scan is on-device only before the system dialog appears.
 */
export async function requestPhotoPermission(): Promise<PhotoPermissionState> {
  const result = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
  await AsyncStorage.setItem(EXPLAINER_SEEN_KEY, "1");
  return toState(result);
}

export async function hasSeenPhotoExplainer(): Promise<boolean> {
  return (await AsyncStorage.getItem(EXPLAINER_SEEN_KEY)) === "1";
}

/**
 * Re-opens the OS "limited access" picker so the user can add more photos.
 * A no-op (resolves silently) when access is already 'all' or unsupported.
 */
export async function presentLimitedLibraryPicker(): Promise<void> {
  try {
    await MediaLibrary.presentPermissionsPicker(["photo"]);
  } catch {
    // Unavailable on this platform/OS version.
  }
}
