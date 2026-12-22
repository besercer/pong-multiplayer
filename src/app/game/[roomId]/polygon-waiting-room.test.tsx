// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/game/paddle-color-picker", () => ({
  PaddleColorPicker: () => <div data-testid="paddle-color-picker" />,
}));

vi.mock("@/components/game/share-room-link", () => ({
  ShareRoomLink: () => <div data-testid="share-room-link" />,
}));

vi.mock("@/components/game/leave-room-button", () => ({
  LeaveRoomButton: ({ onLeave }: { onLeave: () => void }) => (
    <button onClick={onLeave}>leaveRoom</button>
  ),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import { PolygonWaitingRoom } from "./polygon-waiting-room";

// ─── Helpers ────────────────────────────────────────────────

function renderWaitingRoom(overrides: Partial<Parameters<typeof PolygonWaitingRoom>[0]> = {}) {
  const onForceStart = vi.fn();
  render(
    <PolygonWaitingRoom
      polygonPlayers={[
        { id: "p1", displayName: "Alice", sideIndex: 0, isAnonymous: true },
      ]}
      maxPlayers={5}
      myPlayerId="p1"
      mySideIndex={0}
      myPaddleColor="#ffffff"
      roomCreatorId="p1"
      roomId="room-1"
      roomName="Test Room"
      scoreLimit={3}
      mapTheme="classic"
      advancedMode={false}
      isStarting={false}
      onForceStart={onForceStart}
      onPaddleColorChange={vi.fn()}
      onLeave={vi.fn()}
      {...overrides}
    />,
  );
  return { onForceStart };
}

// ─── Tests ──────────────────────────────────────────────────

describe("PolygonWaitingRoom", () => {
  it("calls onForceStart with maxPlayers when the creator clicks start (#281)", () => {
    const { onForceStart } = renderWaitingRoom();
    fireEvent.click(screen.getByText("startWithBots"));
    expect(onForceStart).toHaveBeenCalledWith(5);
  });

  it("disables the start button and shows a pending label while starting (#281)", () => {
    const { onForceStart } = renderWaitingRoom({ isStarting: true });
    const button = screen.getByText("starting").closest("button");
    expect(button?.hasAttribute("disabled")).toBe(true);
    if (button) fireEvent.click(button);
    expect(onForceStart).not.toHaveBeenCalled();
  });

  it("shows the waiting hint instead of a start button for non-creators", () => {
    renderWaitingRoom({ roomCreatorId: "someone-else" });
    expect(screen.queryByText("startWithBots")).toBeNull();
    expect(screen.getByText("waitingForHost")).toBeDefined();
  });
});
