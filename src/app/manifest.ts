import type { MetadataRoute } from "next";
import { isPrivate } from "@/server/db";

export default function manifest(): MetadataRoute.Manifest {
  const name = isPrivate() ? "Harian" : "Harian demo";
  return {
    id: "/", name, short_name: name, start_url: "/", scope: "/", display: "standalone",
    background_color: "#fafcfd", theme_color: "#fafcfd",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
