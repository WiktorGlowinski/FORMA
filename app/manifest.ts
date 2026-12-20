import type { MetadataRoute } from "next";

// Manifest aplikacji webowej (PWA): ikona na ekranie głównym, pełny ekran, warunek powiadomień push na iPhonie.
// start_url = /login: zalogowany użytkownik jest stamtąd od razu przekierowywany do swojego panelu.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FORMA — ocena zawodników po treningu",
    short_name: "FORMA",
    description: "Szybka ocena po treningu, konspekty i samopoczucie zawodników.",
    lang: "pl",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f5eb",
    theme_color: "#174c35",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
