"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TeamVariant, PlayerSlot } from "@/types/game";
import { PADDLE_HEIGHT } from "@/server/game/constants";
import { useDeviceMotion } from "./use-device-motion";

// ─── Types ───────────────────────────────────────────────────

type SendWsFn = (type: "game:input", payload: {
  direction: "up" | "down" | "none";
  tick: number;
  sprint: boolean;
  targetY?: number;
}) => void;

interface UseGameInputOptions {
  send: SendWsFn;
  tickRef: React.RefObject<number>;
  teamVariant: TeamVariant | undefined;
  mySlot: PlayerSlot | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  motionEnabled?: boolean;
  motionSensitivity?: number;
}

interface UseGameInputReturn {
  localPaddleY: number | null;
  motionRecalibrate: () => void;
}

// ─── Hook ────────────────────────────────────────────────────

export function useGameInput({
  send,
  tickRef,
  teamVariant,
  mySlot,
  canvasRef,
  motionEnabled = false,
  motionSensitivity = 1.0,
}: UseGameInputOptions): UseGameInputReturn {
  const currentInput = useRef<"up" | "down" | "none">("none");
  const sprintActive = useRef(false);
  const lastSentSprint = useRef(false);
  const [localPaddleY, setLocalPaddleY] = useState<number | null>(null);
  const mouseActive = useRef(false);

  const sendInput = useCallback(
    (direction: "up" | "down" | "none", targetY?: number) => {
      const sprint = sprintActive.current;
      if (targetY !== undefined) {
        // Mouse mode: always send targetY
        currentInput.current = direction;
        lastSentSprint.current = sprint;
        send("game:input", { direction, tick: tickRef.current, sprint, targetY });
      } else {
        // Keyboard mode: only send on direction or sprint change
        if (direction === currentInput.current && sprint === lastSentSprint.current) return;
        currentInput.current = direction;
        lastSentSprint.current = sprint;
        send("game:input", { direction, tick: tickRef.current, sprint });
      }
    },
    [send, tickRef],
  );

  // ─── Keyboard Input ─────────────────────────────────────

  useEffect(() => {
    const keysDown = new Set<string>();

    function getDirection(): "up" | "down" | "none" {
      if (keysDown.has("up") && keysDown.has("down")) return "none";
      if (keysDown.has("up")) return "up";
      if (keysDown.has("down")) return "down";
      return "none";
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        keysDown.add("up");
        mouseActive.current = false;
        setLocalPaddleY(null);
        sendInput(getDirection());
      }
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        keysDown.add("down");
        mouseActive.current = false;
        setLocalPaddleY(null);
        sendInput(getDirection());
      }
      if (e.key === " ") {
        e.preventDefault();
        sprintActive.current = true;
        // Re-send current direction with sprint flag
        sendInput(getDirection());
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        keysDown.delete("up");
      }
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        keysDown.delete("down");
      }
      if (e.key === " ") {
        sprintActive.current = false;
      }
      sendInput(getDirection());
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [sendInput]);

  // ─── Mouse Input ────────────────────────────────────────

  useEffect(() => {
    let lastTargetY = -1;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;

    function handleMouseMove(e: MouseEvent) {
      const container = canvasRef.current;
      if (!container) return;

      mouseActive.current = true;
      const rect = container.getBoundingClientRect();
      const relativeY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      // Clamp to zone bounds for split-zone 2v2
      let constrainedY = relativeY;
      if (teamVariant === "split-zone" && mySlot) {
        const isBack = mySlot === "leftBack" || mySlot === "rightBack";
        const zoneMin = isBack ? 0 : 0.5;
        const zoneMax = isBack ? 0.5 : 1;
        const halfHeight = PADDLE_HEIGHT / 2;
        // Keep paddle edges within zone: center at [zoneMin+half, zoneMax-half]
        constrainedY = Math.max(zoneMin + halfHeight, Math.min(zoneMax - halfHeight, relativeY));
      }

      // Local prediction: show paddle at constrained position immediately
      setLocalPaddleY(constrainedY);

      // Throttle network sends to ~60/s (every 16ms)
      const quantized = Math.round(relativeY * 1000) / 1000;
      if (quantized === lastTargetY) return;
      lastTargetY = quantized;

      if (!throttleTimer) {
        sendInput("none", quantized);
        throttleTimer = setTimeout(() => {
          throttleTimer = null;
        }, 16);
      }
    }

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (throttleTimer) clearTimeout(throttleTimer);
    };
  }, [sendInput, teamVariant, mySlot, canvasRef]);

  // ─── Touch Input ─────────────────────────────────────────

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;

    let lastTargetY = -1;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTapTime = 0;

    function getConstrainedY(touch: Touch): number {
      const rect = container!.getBoundingClientRect();
      const relativeY = Math.max(0, Math.min(1, (touch.clientY - rect.top) / rect.height));

      if (teamVariant === "split-zone" && mySlot) {
        const isBack = mySlot === "leftBack" || mySlot === "rightBack";
        const zoneMin = isBack ? 0 : 0.5;
        const zoneMax = isBack ? 0.5 : 1;
        const halfHeight = PADDLE_HEIGHT / 2;
        return Math.max(zoneMin + halfHeight, Math.min(zoneMax - halfHeight, relativeY));
      }
      return relativeY;
    }

    function handleTouchStart(e: TouchEvent) {
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;

      // Double-tap sprint toggle
      const now = Date.now();
      if (now - lastTapTime < 300) {
        sprintActive.current = !sprintActive.current;
      }
      lastTapTime = now;

      const y = getConstrainedY(touch);
      setLocalPaddleY(y);
      mouseActive.current = true;
      const quantized = Math.round(y * 1000) / 1000;
      lastTargetY = quantized;
      sendInput("none", quantized);
    }

    function handleTouchMove(e: TouchEvent) {
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;

      const y = getConstrainedY(touch);
      setLocalPaddleY(y);

      const quantized = Math.round(y * 1000) / 1000;
      if (quantized === lastTargetY) return;
      lastTargetY = quantized;

      if (!throttleTimer) {
        sendInput("none", quantized);
        throttleTimer = setTimeout(() => { throttleTimer = null; }, 16);
      }
    }

    container.addEventListener("touchstart", handleTouchStart, { passive: false });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      if (throttleTimer) clearTimeout(throttleTimer);
    };
  }, [sendInput, teamVariant, mySlot, canvasRef]);

  // ─── Device Motion Input ─────────────────────────────────

  const motionSendRef = useRef(sendInput);
  useEffect(() => { motionSendRef.current = sendInput; }, [sendInput]);

  const handleMotionPosition = useCallback((pos: number) => {
    let constrainedPos = pos;
    if (teamVariant === "split-zone" && mySlot) {
      const isBack = mySlot === "leftBack" || mySlot === "rightBack";
      const zoneMin = isBack ? 0 : 0.5;
      const zoneMax = isBack ? 0.5 : 1;
      const halfHeight = PADDLE_HEIGHT / 2;
      constrainedPos = Math.max(zoneMin + halfHeight, Math.min(zoneMax - halfHeight, pos));
    }
    setLocalPaddleY(constrainedPos);
    const quantized = Math.round(constrainedPos * 1000) / 1000;
    motionSendRef.current("none", quantized);
  }, [teamVariant, mySlot]);

  const handleMotionSprint = useCallback((active: boolean) => {
    sprintActive.current = active;
  }, []);

  const { recalibrate: motionRecalibrate } = useDeviceMotion({
    enabled: motionEnabled,
    sensitivity: motionSensitivity,
    onPaddlePosition: handleMotionPosition,
    onSprint: handleMotionSprint,
  });

  return { localPaddleY, motionRecalibrate };
}
