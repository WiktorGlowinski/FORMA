import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

const publicPaths = [
  "/",
  "/jak-dziala",
  "/demo",
  "/kontakt",
  "/regulamin",
  "/polityka-prywatnosci",
  "/rodo",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPaths.map((path) => ({
    url: new URL(path, siteUrl).toString(),
  }));
}
