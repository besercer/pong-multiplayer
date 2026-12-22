import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://pong.example.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/lobby", "/leaderboard", "/privacy"],
      disallow: ["/login", "/register", "/reset-password", "/forgot-password", "/game/", "/profile", "/api/"],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
