import { Redirect } from "expo-router";

/**
 * Deep-link target for the home-screen streak widget (`worldly://go`).
 * Mirrors the Go! button on the home tab.
 */
export default function GoRedirect() {
  return (
    <Redirect
      href={{
        pathname: "/game/session",
        params: {
          mode: "countries",
          region: "world",
          gameType: "learning",
          source: "go",
        },
      }}
    />
  );
}
