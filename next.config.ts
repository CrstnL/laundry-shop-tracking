import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is turned OFF on purpose: almost every page in this app
  // depends on the logged-in user (cookies), so pages are rendered fresh on
  // each request. This keeps data-fetching simple to reason about and avoids
  // ever caching one user's data for another user.
  cacheComponents: false,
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
