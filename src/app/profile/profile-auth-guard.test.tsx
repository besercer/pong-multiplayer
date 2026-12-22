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

// ─── Import AFTER mocks ─────────────────────────────────────

import { ProfileAuthGuard } from "./profile-auth-guard";

// ─── Tests ──────────────────────────────────────────────────

describe("ProfileAuthGuard", () => {
  it("renders sign-in required heading", () => {
    render(<ProfileAuthGuard />);
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toBeDefined();
    expect(heading.textContent).toBe("signInRequired");
  });

  it("renders sign-in description", () => {
    render(<ProfileAuthGuard />);
    expect(screen.getByText("signInDescription")).toBeDefined();
  });

  it("has a link to register page", () => {
    render(<ProfileAuthGuard />);
    const registerLink = screen.getByText("createAccount").closest("a");
    expect(registerLink).toBeDefined();
    expect(registerLink?.getAttribute("href")).toBe("/register");
  });

  it("has a link to login page", () => {
    render(<ProfileAuthGuard />);
    const loginLink = screen.getByText("signIn").closest("a");
    expect(loginLink).toBeDefined();
    expect(loginLink?.getAttribute("href")).toBe("/login");
  });

  it("renders login icon as decorative (aria-hidden)", () => {
    const { container } = render(<ProfileAuthGuard />);
    const icon = container.querySelector("[aria-hidden='true']");
    expect(icon).toBeDefined();
  });
});
