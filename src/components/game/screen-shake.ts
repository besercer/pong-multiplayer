// ─── Screen Shake System ─────────────────────────────────────
//
// Usage:
//   const shake = createShakeSystem();
//   shake.trigger(0.8, 150);          // intensity 0-1, duration ms
//   const { x, y } = shake.update(); // call each frame, apply via ctx.translate

const MAX_PIXEL_OFFSET = 5;

interface ShakeState {
  active: boolean;
  intensity: number; // 0–1
  duration: number;  // ms
  startTime: number;
}

export interface ShakeSystem {
  trigger(intensity: number, duration?: number): void;
  update(): { x: number; y: number };
}

export function createShakeSystem(): ShakeSystem {
  const state: ShakeState = {
    active: false,
    intensity: 0,
    duration: 0,
    startTime: 0,
  };

  return {
    trigger(intensity: number, duration = 100): void {
      // Allow overriding with stronger shake mid-animation
      if (state.active && intensity <= state.intensity) return;
      state.active = true;
      state.intensity = Math.min(1, Math.max(0, intensity));
      state.duration = duration;
      state.startTime = Date.now();
    },

    update(): { x: number; y: number } {
      if (!state.active) return { x: 0, y: 0 };

      const elapsed = Date.now() - state.startTime;
      if (elapsed >= state.duration) {
        state.active = false;
        return { x: 0, y: 0 };
      }

      const decay = 1 - elapsed / state.duration;
      const maxOffset = state.intensity * MAX_PIXEL_OFFSET * decay;

      return {
        x: (Math.random() * 2 - 1) * maxOffset,
        y: (Math.random() * 2 - 1) * maxOffset,
      };
    },
  };
}
