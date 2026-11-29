import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

let correctSound: AudioPlayer | null = null;
let incorrectSound: AudioPlayer | null = null;
let isLoaded = false;

export const soundManager = {
  async load(): Promise<void> {
    if (isLoaded) return;
    await setAudioModeAsync({
      playsInSilentMode: false,
      allowsRecording: false,
      shouldPlayInBackground: false,
      shouldRouteThroughEarpiece: false,
      interruptionMode: "duckOthers",
    });
    correctSound = createAudioPlayer(require("../../assets/audio/correct.wav"));
    incorrectSound = createAudioPlayer(require("../../assets/audio/incorrect.wav"));
    isLoaded = true;
  },

  async playCorrect(): Promise<void> {
    if (!correctSound) return;
    try {
      await correctSound.seekTo(0);
      correctSound.play();
    } catch {
      // ignore playback errors
    }
  },

  async playIncorrect(): Promise<void> {
    if (!incorrectSound) return;
    try {
      await incorrectSound.seekTo(0);
      incorrectSound.play();
    } catch {
      // ignore playback errors
    }
  },

  async unload(): Promise<void> {
    try {
      correctSound?.release();
      incorrectSound?.release();
    } catch {
      // ignore
    }
    correctSound = null;
    incorrectSound = null;
    isLoaded = false;
  },
};
