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
    // Must track the poster palette: --color-bone (the page background) and
    // --color-bottle, which app/layout.tsx also declares as the theme colour.
    background_color: "#faf5ea",
    theme_color: "#0c5c3e",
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
