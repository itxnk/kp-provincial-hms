import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Required for Docker: produces .next/standalone with a self-contained server.js
  output: "standalone",
};

export default nextConfig;
