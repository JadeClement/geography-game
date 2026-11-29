import type { ComponentType } from "react";
import { NativeModules } from "react-native";
import { SessionMapFlat } from "./SessionMapFlat";

type Props = {
  region?: string;
  promptIds?: string[];
  highlightId?: string | null;
  wrongId?: string | null;
  interactive?: boolean;
  onSelect?: (countryId: string) => void;
};

const hasNativeMapbox = Boolean(NativeModules.RNMBXModule);
const hasToken = Boolean(process.env.EXPO_PUBLIC_MAPBOX_TOKEN);

let SessionMapNative: ComponentType<Props> | null = null;
if (hasNativeMapbox && hasToken) {
  try {
    SessionMapNative = require("./SessionMapNative").SessionMapNative;
  } catch {
    SessionMapNative = null;
  }
}

/**
 * Prefers the native Mapbox globe when the binary includes `@rnmapbox/maps`
 * and a token is set; otherwise the SVG flat map.
 */
export function SessionMap(props: Props) {
  if (SessionMapNative) {
    return <SessionMapNative {...props} />;
  }
  return <SessionMapFlat {...props} />;
}
