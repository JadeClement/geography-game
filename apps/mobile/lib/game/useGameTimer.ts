import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Game stopwatch with pause accounting — port of web `useGameTimer`.
 */
export function useGameTimer(running: boolean) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [finalElapsedMs, setFinalElapsedMs] = useState(0);

  const startTimeRef = useRef<number | null>(null);
  const pausedMsRef = useRef(0);
  const pauseStartedAtRef = useRef<number | null>(null);

  const getElapsedMs = useCallback(() => {
    if (startTimeRef.current == null) return 0;
    let pausedMs = pausedMsRef.current;
    if (pauseStartedAtRef.current != null) {
      pausedMs += Date.now() - pauseStartedAtRef.current;
    }
    return Math.max(0, Date.now() - startTimeRef.current - pausedMs);
  }, []);

  const pause = useCallback(() => {
    if (pauseStartedAtRef.current != null) return;
    pauseStartedAtRef.current = Date.now();
  }, []);

  const resume = useCallback(() => {
    if (pauseStartedAtRef.current == null) return;
    pausedMsRef.current += Date.now() - pauseStartedAtRef.current;
    pauseStartedAtRef.current = null;
  }, []);

  const start = useCallback(() => {
    startTimeRef.current = Date.now();
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    setElapsedMs(0);
    setFinalElapsedMs(0);
  }, []);

  const stop = useCallback(() => {
    const elapsed = getElapsedMs();
    setFinalElapsedMs(elapsed);
    setElapsedMs(elapsed);
    return elapsed;
  }, [getElapsedMs]);

  const reset = useCallback(() => {
    startTimeRef.current = null;
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    setElapsedMs(0);
    setFinalElapsedMs(0);
  }, []);

  useEffect(() => {
    if (!running) return;
    const tick = () => setElapsedMs(getElapsedMs());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [running, getElapsedMs]);

  return {
    elapsedMs,
    finalElapsedMs,
    getElapsedMs,
    pause,
    resume,
    start,
    stop,
    reset,
  };
}
