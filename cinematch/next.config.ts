import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "*.app.github.dev",
    "*.githubpreview.dev",
  ],
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
