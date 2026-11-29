import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Naija Brief",
    short_name: "Naija Brief",
    description:
      "Your Nigeria-first morning news briefing — read aloud across politics, tech, business, markets, sport and the world.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    // Must track --color-field, which app/layout.tsx also declares.
    background_color: "#f3f7f1",
    theme_color: "#f3f7f1",
    categories: ["news", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
