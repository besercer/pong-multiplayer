import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pong Multiplayer",
    short_name: "Pong",
    description: "Fast-paced multiplayer Pong in your browser. No download required.",
    start_url: "/",
    display: "standalone",
    background_color: "#0d0d1a",
    theme_color: "#00dcff",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
