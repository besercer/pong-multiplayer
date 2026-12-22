// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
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

import NotFound from "./not-found";

// ─── Tests ──────────────────────────────────────────────────

describe("NotFound", () => {
  it("renders 404 heading", () => {
    render(<NotFound />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toBeDefined();
    expect(heading.textContent).toBe("404");
  });

  it("renders aria-label with translated title key", () => {
    render(<NotFound />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.getAttribute("aria-label")).toBe("title");
  });

  it("renders heading and description text keys", () => {
    render(<NotFound />);
    expect(screen.getByText("heading")).toBeDefined();
    expect(screen.getByText("description")).toBeDefined();
  });

  it("has a link to lobby", () => {
    render(<NotFound />);
    const lobbyLink = screen.getByText("goToLobby").closest("a");
    expect(lobbyLink).toBeDefined();
    expect(lobbyLink?.getAttribute("href")).toBe("/lobby");
  });

  it("renders the arcade illustration with translated alt text and fixed dimensions", () => {
    render(<NotFound />);
    const img = screen.getByAltText("imageAlt");
    expect(img.getAttribute("src")).toBe("/404-arcade.png");
    expect(img.getAttribute("width")).toBe("800");
    expect(img.getAttribute("height")).toBe("800");
  });

  it("has a link to home", () => {
    render(<NotFound />);
    const homeLink = screen.getByText("goHome").closest("a");
    expect(homeLink).toBeDefined();
    expect(homeLink?.getAttribute("href")).toBe("/");
  });
});
