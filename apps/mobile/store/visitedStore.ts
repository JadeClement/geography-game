import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type VisitedEntry = {
  countryId: string;
  source: "photo" | "manual";
  firstSeen: string | null;
  evidenceCount: number;
  confirmed: boolean;
};

type VisitedState = {
  /** Confirmed countries only, keyed by ISO3 — mirrors the server. */
  visited: Record<string, VisitedEntry>;
  /** Unconfirmed "did you visit these too?" candidates awaiting user action. */
  pendingReview: VisitedEntry[];
  lastScanAt: number | null;
  isScanning: boolean;
  scanProgress: number;
  setVisited: (entries: VisitedEntry[]) => void;
  setPendingReview: (entries: VisitedEntry[]) => void;
  removePendingReview: (countryId: string) => void;
  setLastScanAt: (ts: number) => void;
  setScanning: (scanning: boolean) => void;
  setScanProgress: (n: number) => void;
  clearAll: () => void;
};

export const useVisitedStore = create<VisitedState>()(
  persist(
    (set, get) => ({
      visited: {},
      pendingReview: [],
      lastScanAt: null,
      isScanning: false,
      scanProgress: 0,
      setVisited: (entries) =>
        set({ visited: Object.fromEntries(entries.map((e) => [e.countryId, e])) }),
      setPendingReview: (entries) => set({ pendingReview: entries }),
      removePendingReview: (countryId) =>
        set({
          pendingReview: get().pendingReview.filter((e) => e.countryId !== countryId),
        }),
      setLastScanAt: (lastScanAt) => set({ lastScanAt }),
      setScanning: (isScanning) =>
        set({ isScanning, scanProgress: isScanning ? 0 : get().scanProgress }),
      setScanProgress: (scanProgress) => set({ scanProgress }),
      clearAll: () => set({ visited: {}, pendingReview: [], lastScanAt: null }),
    }),
    {
      name: "worldly-visited",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        visited: state.visited,
        pendingReview: state.pendingReview,
        lastScanAt: state.lastScanAt,
      }),
    }
  )
);
