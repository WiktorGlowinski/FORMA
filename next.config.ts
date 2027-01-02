import type { NextConfig } from "next";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const migrationFiles = readdirSync(join(process.cwd(), "supabase", "migrations"))
  .filter((fileName) => /^\d+_.+\.sql$/.test(fileName))
  .sort();
const latestMigrationFile = migrationFiles[migrationFiles.length - 1];

if (!latestMigrationFile) {
  throw new Error("Nie znaleziono plików migracji Supabase.");
}

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    FORMA_BUILD_LATEST_MIGRATION: latestMigrationFile.split("_")[0],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;