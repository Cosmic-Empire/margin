import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The project sits under a Desktop folder that has its own lockfile.
  // Pin the workspace root so builds only trace this project.
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
