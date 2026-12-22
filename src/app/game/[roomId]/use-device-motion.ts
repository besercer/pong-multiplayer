"use client";

import { useCallback, useEffect, useRef } from "react";

// ─── Types ───────────────────────────────────────────────────

interface UseDeviceMotionOptions {
  enabled: boolean;
  sensitivity: number; // 0.5–2.0, default 1.0
  onPaddlePosition: (pos: number) => void; // 0–1 normalized
  onSprint: (active: boolean) => void;
}

interface UseDeviceMotionReturn {
  available: boolean;
  recalibrate: () => void;
}

// ─── iOS permission helper ────────────────────────────────────

export async function requestMotionPermission(): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doeEvent = DeviceOrientationEvent as any;
  if (typeof doeEvent.requestPermission === "function") {
    try {
      const result = await doeEvent.requestPermission();
      return result === "granted";
    } catch {
      return false;
    }
  }
  return true; // Android / non-iOS: no permission needed
}

export function isMotionAvailable(): boolean {
  return typeof window !== "undefined" && "DeviceOrientationEvent" in window;
}

// ─── Hook ────────────────────────────────────────────────────

export function useDeviceMotion({
  enabled,
  sensitivity,
  onPaddlePosition,
  onSprint,
}: UseDeviceMotionOptions): UseDeviceMotionReturn {
  const available = isMotionAvailable();
  const calibrationRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);

  const recalibrate = useCallback(() => {
    calibrationRef.current = null;
  }, []);

  // Double-tap sprint gesture on the document
  useEffect(() => {
    if (!enabled) return;

    let sprintActive = false;

    function handleTouchStart(e: TouchEvent) {
      if (e.touches.length !== 1) return;
      const now = Date.now();
      if (now - lastTapRef.current < 300) {
        sprintActive = !sprintActive;
        onSprint(sprintActive);
      }
      lastTapRef.current = now;
    }

    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    return () => document.removeEventListener("touchstart", handleTouchStart);
  }, [enabled, onSprint]);

  // Device orientation → paddle position
  useEffect(() => {
    if (!enabled || !available) return;

    function handleOrientation(e: DeviceOrientationEvent) {
      // Portrait: gamma (left/right tilt) controls up/down paddle
      // Landscape: beta (front/back tilt) controls up/down paddle
      const orientationType = screen.orientation?.type ?? "portrait-primary";
      const isLandscape = orientationType.includes("landscape");
      const tilt = isLandscape ? e.beta : e.gamma;
      if (tilt === null) return;

      // Calibrate: first reading becomes neutral (center)
      if (calibrationRef.current === null) {
        calibrationRef.current = tilt;
      }

      const relativeTilt = tilt - calibrationRef.current;

      // 15 degrees * sensitivity = full paddle range; sensitivity > 1 = more sensitive
      const maxAngle = 15 / sensitivity;
      const normalized = 0.5 + (relativeTilt / maxAngle) * 0.5;
      const clamped = Math.max(0, Math.min(1, normalized));
      onPaddlePosition(clamped);
    }

    // Recalibrate when orientation changes (portrait ↔ landscape)
    function handleOrientationChange() {
      calibrationRef.current = null;
    }

    window.addEventListener("deviceorientation", handleOrientation);
    screen.orientation?.addEventListener("change", handleOrientationChange);

    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
      screen.orientation?.removeEventListener("change", handleOrientationChange);
    };
  }, [enabled, available, sensitivity, onPaddlePosition]);

  return { available, recalibrate };
}
