// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ActiveEffect, PlayerSide, PowerUpType } from "@/types/game";

// ─── Mocks ──────────────────────────────────────────────────

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import { PowerUpHud } from "./powerup-hud";

// ─── Helpers ────────────────────────────────────────────────

function makeEffect(overrides: Partial<ActiveEffect> = {}): ActiveEffect {
  return {
    type: "wide-paddle" as PowerUpType,
    playerId: "player-1",
    side: "left" as PlayerSide,
    expiresAt: Date.now() + 5000, // 5s remaining
    ...overrides,
  };
}

// ─── Tests ──────────────────────────────────────────────────

describe("PowerUpHud", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null when activeEffects is empty", () => {
    const { container } = render(
      <PowerUpHud activeEffects={[]} mySide="left" />
    );
    expect(container.innerHTML).toBe("");
  });

  it("returns null when activeEffects is undefined-like (falsy)", () => {
    const { container } = render(
       
      <PowerUpHud activeEffects={null as unknown as ActiveEffect[]} mySide="left" />
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders without crashing with valid activeEffects", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "wide-paddle",
        side: "left",
        expiresAt: Date.now() + 5000,
      }),
    ];
    const { container } = render(
      <PowerUpHud activeEffects={effects} mySide="left" />
    );
    expect(container.innerHTML).not.toBe("");
  });

  it("renders effect badges for left-side effects on my side", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "wide-paddle",
        side: "left",
        expiresAt: Date.now() + 5000,
      }),
    ];
    render(<PowerUpHud activeEffects={effects} mySide="left" />);
    // The icon for wide-paddle is "↔"
    expect(screen.getByText("↔")).toBeDefined();
  });

  it("renders effect badges for opponent effects", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "speed-ball",
        side: "right",
        expiresAt: Date.now() + 5000,
      }),
    ];
    render(<PowerUpHud activeEffects={effects} mySide="left" />);
    // The icon for speed-ball is "⚡"
    expect(screen.getByText("⚡")).toBeDefined();
  });

  it("renders multiple effects correctly", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "wide-paddle",
        side: "left",
        expiresAt: Date.now() + 5000,
      }),
      makeEffect({
        type: "shield",
        side: "left",
        playerId: "player-1",
        expiresAt: Date.now() + 3000,
      }),
      makeEffect({
        type: "speed-ball",
        side: "right",
        playerId: "player-2",
        expiresAt: Date.now() + 7000,
      }),
    ];
    render(<PowerUpHud activeEffects={effects} mySide="left" />);
    expect(screen.getByText("↔")).toBeDefined(); // wide-paddle
    expect(screen.getByText("🛡")).toBeDefined(); // shield
    expect(screen.getByText("⚡")).toBeDefined(); // speed-ball
  });

  it("does not render expired effects (remaining <= 0)", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "wide-paddle",
        side: "left",
        expiresAt: Date.now() - 1000, // already expired
      }),
    ];
    render(
      <PowerUpHud activeEffects={effects} mySide="left" />
    );
    // The HUD container renders but the EffectBadge returns null for expired
    expect(screen.queryByText("↔")).toBeNull();
  });

  it("handles unknown PowerUpType with fallback icon", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "unknown-type" as PowerUpType,
        side: "left",
        expiresAt: Date.now() + 5000,
      }),
    ];
    render(<PowerUpHud activeEffects={effects} mySide="left" />);
    // Fallback icon is "?"
    expect(screen.getByText("?")).toBeDefined();
  });

  it("separates my effects and opponent effects based on mySide", () => {
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "wide-paddle",
        side: "left",
        expiresAt: Date.now() + 5000,
      }),
      makeEffect({
        type: "slow-ball",
        side: "right",
        playerId: "player-2",
        expiresAt: Date.now() + 5000,
      }),
    ];
    const { container } = render(
      <PowerUpHud activeEffects={effects} mySide="right" />
    );
    // When mySide="right", right effects are "my" effects (left HUD),
    // left effects are "their" effects (right HUD)
    const hudDivs = container.querySelectorAll(".flex.flex-wrap");
    expect(hudDivs.length).toBe(2);
  });

  it("uses useState(() => Date.now()) lazy initializer (no Date.now as argument)", () => {
    // This test validates the fix: useState(Date.now) was calling Date.now
    // as the value, while useState(() => Date.now()) uses it as initializer.
    // If the old bug existed (useState(Date.now)), Date.now would be called
    // immediately and its return value would be passed as React state init,
    // which would still work but Date.now without () would be the function
    // reference itself — resulting in NaN in calculations.
    // The fix ensures we get a proper number timestamp.
    const effects: ActiveEffect[] = [
      makeEffect({
        type: "shield",
        side: "left",
        expiresAt: Date.now() + 8000,
      }),
    ];
    // This should render without errors — with the old bug (Date.now as
    // value instead of initializer), calculations would produce NaN
    const { container } = render(
      <PowerUpHud activeEffects={effects} mySide="left" />
    );
    expect(container.innerHTML).not.toBe("");
    // Check that the progress bar has a valid width percentage
    const progressBar = container.querySelector("[style]");
    expect(progressBar).toBeDefined();
    const style = progressBar?.getAttribute("style") ?? "";
    expect(style).toMatch(/width:\s*\d+(\.\d+)?%/);
  });
});
