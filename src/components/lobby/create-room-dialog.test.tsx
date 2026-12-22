// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    width,
    height,
    className,
  }: {
    src: string;
    alt: string;
    width: number;
    height: number;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import { CreateRoomPanel } from "./create-room-dialog";

// ─── Tests ──────────────────────────────────────────────────

describe("CreateRoomPanel", () => {
  it("renders an arena thumbnail for each of the 7 map themes", () => {
    render(<CreateRoomPanel onCreateRoom={vi.fn()} onClose={vi.fn()} />);
    const sources = Array.from(
      document.querySelectorAll('img[src^="/themes/"]'),
    ).map((img) => img.getAttribute("src"));
    expect(sources).toEqual([
      "/themes/classic.png",
      "/themes/tennis.png",
      "/themes/hockey.png",
      "/themes/table-tennis.png",
      "/themes/playground.png",
      "/themes/party.png",
      "/themes/space.png",
    ]);
  });

  it("marks only the selected theme with aria-pressed", () => {
    render(<CreateRoomPanel onCreateRoom={vi.fn()} onClose={vi.fn()} />);
    const classicButton = screen.getByText("themeClassic").closest("button");
    expect(classicButton?.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByText("themeParty"));
    expect(
      screen.getByText("themeParty").closest("button")?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(classicButton?.getAttribute("aria-pressed")).toBe("false");
  });

  it("submits the selected map theme", () => {
    const onCreateRoom = vi.fn();
    render(<CreateRoomPanel onCreateRoom={onCreateRoom} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText("themeSpace"));
    fireEvent.click(screen.getByText("createButton"));

    expect(onCreateRoom).toHaveBeenCalledTimes(1);
    expect(onCreateRoom).toHaveBeenCalledWith(
      expect.objectContaining({ mapTheme: "space" }),
    );
  });
});
