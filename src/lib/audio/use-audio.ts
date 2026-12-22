"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { getAudioManager, type SoundFn, type SoundName } from "./audio-manager";

// ─── External store for reactive muted/volume state ─────────

type AudioSnapshot = {
  muted: boolean;
  volume: number;
  musicVolume: number;
};

let snapshot: AudioSnapshot = { muted: false, volume: 0.7, musicVolume: 0.4 };
const listeners = new Set<() => void>();

function notifyListeners(): void {
  const mgr = getAudioManager();
  snapshot = {
    muted: mgr.muted,
    volume: mgr.volume,
    musicVolume: mgr.musicVolume,
  };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): AudioSnapshot {
  return snapshot;
}

// ─── Hook ───────────────────────────────────────────────────

export function useAudio() {
  const managerRef = useRef(getAudioManager());
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Initialize snapshot on first render
  useEffect(() => {
    const mgr = managerRef.current;
    snapshot = {
      muted: mgr.muted,
      volume: mgr.volume,
      musicVolume: mgr.musicVolume,
    };
  }, []);

  // Ensure context on first user interaction
  useEffect(() => {
    const mgr = managerRef.current;
    const handler = () => {
      mgr.ensureContext();
      mgr.resume();
      window.removeEventListener("click", handler);
      window.removeEventListener("keydown", handler);
    };
    window.addEventListener("click", handler, { once: true });
    window.addEventListener("keydown", handler, { once: true });
    return () => {
      window.removeEventListener("click", handler);
      window.removeEventListener("keydown", handler);
    };
  }, []);

  // Resume AudioContext when tab becomes visible again
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        managerRef.current.resume();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const playSound = useCallback((name: SoundName) => {
    managerRef.current.play(name);
  }, []);

  const playFn = useCallback((fn: SoundFn) => {
    managerRef.current.playFn(fn);
  }, []);

  const setVolume = useCallback((v: number) => {
    managerRef.current.volume = v;
    notifyListeners();
  }, []);

  const setMusicVolume = useCallback((v: number) => {
    managerRef.current.musicVolume = v;
    notifyListeners();
  }, []);

  const toggleMute = useCallback(() => {
    managerRef.current.toggleMute();
    notifyListeners();
  }, []);

  return {
    playSound,
    playFn,
    setVolume,
    setMusicVolume,
    toggleMute,
    muted: state.muted,
    volume: state.volume,
    musicVolume: state.musicVolume,
  };
}
