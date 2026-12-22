// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import { QuickMatchButton } from "./quick-match-button";

// ─── Helpers ────────────────────────────────────────────────

function renderButton(overrides: Partial<Parameters<typeof QuickMatchButton>[0]> = {}) {
  const send = vi.fn(() => true);
  const on = vi.fn(() => () => {});
  render(
    <QuickMatchButton send={send} on={on} wsStatus="connected" {...overrides} />,
  );
  return { send, on };
}

// ─── Tests ──────────────────────────────────────────────────

describe("QuickMatchButton", () => {
  it("opens the mode picker with all four mode tiles", () => {
    renderButton();
    fireEvent.click(screen.getByTestId("quick-match-button"));

    for (const mode of ["1v1", "ai", "2v2", "polygon"]) {
      expect(screen.getByTestId(`quick-match-mode-${mode}`)).toBeDefined();
    }
    expect(screen.getByText("chooseMode")).toBeDefined();
  });

  it("sends matchmaking:quickMatch with the chosen mode", () => {
    const { send } = renderButton();
    fireEvent.click(screen.getByTestId("quick-match-button"));
    fireEvent.click(screen.getByTestId("quick-match-mode-polygon"));

    expect(send).toHaveBeenCalledWith("matchmaking:quickMatch", { gameMode: "polygon" });
  });

  it("cancel returns from the mode picker to the CTA", () => {
    renderButton();
    fireEvent.click(screen.getByTestId("quick-match-button"));
    fireEvent.click(screen.getByText("cancel"));

    expect(screen.getByTestId("quick-match-button")).toBeDefined();
    expect(screen.queryByTestId("quick-match-mode-1v1")).toBeNull();
  });

  it("renders the CTA as a lobby link when not connected (never disabled)", () => {
    renderButton({ wsStatus: "disconnected" });
    const cta = screen.getByTestId("quick-match-button");
    expect(cta.tagName).toBe("A");
    expect(cta.getAttribute("href")).toBe("/lobby");
  });
});
