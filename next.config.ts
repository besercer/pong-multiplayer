import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// WebSocket URL for CSP connect-src (defaults to localhost for dev)
const wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001";
const wsProtocol = wsUrl.startsWith("wss://") ? "wss" : "ws";
const wsSecureUrl = wsUrl.replace(/^ws:/, "wss:");

const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'", // Next.js requires unsafe-inline for scripts
      "style-src 'self' 'unsafe-inline'", // Tailwind requires unsafe-inline
      "img-src 'self' data: blob:",
      "font-src 'self'",
      `connect-src 'self' ${wsUrl}${wsProtocol === "ws" ? ` ${wsSecureUrl}` : ""}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  output: "standalone",

  // Dev pages are opened via http://127.0.0.1:3000 (Playwright MCP, WS-auth
  // same-host testing — see ADR-0014). Next 16 blocks cross-origin dev asset
  // requests without this, which silently breaks hydration on 127.0.0.1.
  allowedDevOrigins: ["127.0.0.1"],

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
