import type { MetadataRoute } from "next";

// Lets students add FUT Homes to their home screen — on iPhone that is
// also what unlocks phone notifications (iOS 16.4+).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FUT Homes",
    short_name: "FUT Homes",
    description:
      "Verified off-campus rooms near FUTMINNA — Gidan Kwano, Bosso, Dama and Gidan Mangoro.",
    start_url: "/",
    display: "standalone",
    background_color: "#F3EEFF",
    theme_color: "#5B2BE0",
    icons: [{ src: "/icon.png", sizes: "any", type: "image/png" }],
  };
}
