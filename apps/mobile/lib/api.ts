import { createWorldlyClient } from "@worldly/api-client";
import { tokenStorage } from "./auth/tokenStorage";

const baseURL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

/** Set by AuthProvider so 401s clear React user state — not only SecureStore. */
let onUnauthorizedHandler: (() => void | Promise<void>) | null = null;

export function setUnauthorizedHandler(
  handler: (() => void | Promise<void>) | null
) {
  onUnauthorizedHandler = handler;
}

let unauthorizedCheckInFlight: Promise<void> | null = null;

/**
 * Some web routes still accept cookie sessions only. A 401 there does not mean
 * the mobile Bearer token is dead — confirm with /api/mobile/auth/me first.
 */
async function handleUnauthorized() {
  if (unauthorizedCheckInFlight) return unauthorizedCheckInFlight;

  unauthorizedCheckInFlight = (async () => {
    try {
      const token = await tokenStorage.get();
      if (!token) {
        await onUnauthorizedHandler?.();
        return;
      }
      const res = await fetch(`${baseURL}/api/mobile/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        // Token still valid — ignore 401 from a cookie-only route.
        return;
      }
    } catch {
      // network error while checking — don't wipe session
      return;
    }

    await tokenStorage.clear();
    await onUnauthorizedHandler?.();
  })().finally(() => {
    unauthorizedCheckInFlight = null;
  });

  return unauthorizedCheckInFlight;
}

export const api = createWorldlyClient({
  baseURL,
  getToken: () => tokenStorage.get(),
  onUnauthorized: () => {
    void handleUnauthorized();
  },
});

export { baseURL as API_URL };
