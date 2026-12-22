"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PolygonGeometry, PolygonVertex } from "@/types/game";
import { useDeviceMotion } from "./use-device-motion";

// ─── Types ───────────────────────────────────────────────────

type SendWsFn = (type: "game:input", payload: {
  direction: "up" | "down" | "none";
  tick: number;
  sprint: boolean;
  targetPos?: number;
}) => void;

interface UsePolygonInputOptions {
  send: SendWsFn;
  tickRef: React.RefObject<number>;
  mySideIndex: number | null;
  polygon: PolygonGeometry | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  motionEnabled?: boolean;
  motionSensitivity?: number;
}

interface UsePolygonInputReturn {
  localPaddlePos: number | null; // 0-1 along edge, for local prediction
  motionRecalibrate: () => void;
}

// ─── Geometry Helpers ───────────────────────────────────────

function projectPointOntoEdge(
  px: number,
  py: number,
  start: PolygonVertex,
  end: PolygonVertex,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return 0.5;
  const t = ((px - start.x) * dx + (py - start.y) * dy) / len2;
  return Math.max(0, Math.min(1, t));
}

// ─── Hook ────────────────────────────────────────────────────

export function usePolygonInput({
  send,
  tickRef,
  mySideIndex,
  polygon,
  canvasRef,
  motionEnabled = false,
  motionSensitivity = 1.0,
}: UsePolygonInputOptions): UsePolygonInputReturn {
  const currentInput = useRef<"up" | "down" | "none">("none");
  const sprintActive = useRef(false);
  const lastSentSprint = useRef(false);
  const [localPaddlePos, setLocalPaddlePos] = useState<number | null>(null);
  const mouseActive = useRef(false);

  const sendInput = useCallback(
    (direction: "up" | "down" | "none", targetPos?: number) => {
      const sprint = sprintActive.current;
      if (targetPos !== undefined) {
        currentInput.current = direction;
        lastSentSprint.current = sprint;
        send("game:input", { direction, tick: tickRef.current, sprint, targetPos });
      } else {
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
      if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        keysDown.add("up");
        mouseActive.current = false;
        setLocalPaddlePos(null);
        sendInput(getDirection());
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        keysDown.add("down");
        mouseActive.current = false;
        setLocalPaddlePos(null);
        sendInput(getDirection());
      }
      if (e.key === " ") {
        e.preventDefault();
        sprintActive.current = true;
        sendInput(getDirection());
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "w" || e.key === "W") {
        keysDown.delete("up");
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "s" || e.key === "S") {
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
    let lastTargetPos = -1;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;

    function handleMouseMove(e: MouseEvent) {
      const container = canvasRef.current;
      if (!container || mySideIndex === null || !polygon) return;

      mouseActive.current = true;

      const rect = container.getBoundingClientRect();
      const mx = (e.clientX - rect.left) / rect.width;
      const my = (e.clientY - rect.top) / rect.height;

      const startIdx = mySideIndex;
      const endIdx = (mySideIndex + 1) % polygon.sides;
      const start = polygon.vertices[startIdx];
      const end = polygon.vertices[endIdx];

      const t = projectPointOntoEdge(mx, my, start, end);

      setLocalPaddlePos(t);

      const quantized = Math.round(t * 1000) / 1000;
      if (quantized === lastTargetPos) return;
      lastTargetPos = quantized;

      if (!throttleTimer) {
        sendInput("none", quantized);
        throttleTimer = setTimeout(() => { throttleTimer = null; }, 16);
      }
    }

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (throttleTimer) clearTimeout(throttleTimer);
    };
  }, [sendInput, mySideIndex, polygon, canvasRef]);

  // ─── Touch Input ─────────────────────────────────────────

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;

    let lastTargetPos = -1;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTapTime = 0;

    function getProjectedPos(touch: Touch): number | null {
      if (mySideIndex === null || !polygon) return null;
      const rect = container!.getBoundingClientRect();
      const size = rect.width; // Square canvas
      const nx = (touch.clientX - rect.left) / size;
      const ny = (touch.clientY - rect.top) / size;

      const startIdx = mySideIndex;
      const endIdx = (mySideIndex + 1) % polygon.sides;
      const start = polygon.vertices[startIdx];
      const end = polygon.vertices[endIdx];
      return projectPointOntoEdge(nx, ny, start, end);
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

      const t = getProjectedPos(touch);
      if (t === null) return;
      setLocalPaddlePos(t);
      mouseActive.current = true;
      const quantized = Math.round(t * 1000) / 1000;
      lastTargetPos = quantized;
      sendInput("none", quantized);
    }

    function handleTouchMove(e: TouchEvent) {
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;

      const t = getProjectedPos(touch);
      if (t === null) return;
      setLocalPaddlePos(t);

      const quantized = Math.round(t * 1000) / 1000;
      if (quantized === lastTargetPos) return;
      lastTargetPos = quantized;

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
  }, [sendInput, mySideIndex, polygon, canvasRef]);

  // ─── Device Motion Input ─────────────────────────────────

  const motionSendRef = useRef(sendInput);
  useEffect(() => { motionSendRef.current = sendInput; }, [sendInput]);

  const handleMotionPosition = useCallback((pos: number) => {
    setLocalPaddlePos(pos);
    const quantized = Math.round(pos * 1000) / 1000;
    motionSendRef.current("none", quantized);
  }, []);

  const handleMotionSprint = useCallback((active: boolean) => {
    sprintActive.current = active;
  }, []);

  const { recalibrate: motionRecalibrate } = useDeviceMotion({
    enabled: motionEnabled,
    sensitivity: motionSensitivity,
    onPaddlePosition: handleMotionPosition,
    onSprint: handleMotionSprint,
  });

  return { localPaddlePos, motionRecalibrate };
}
