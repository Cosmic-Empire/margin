import type { NextConfig } from 'next';

const CORS_HEADERS = [
  { key: 'Access-Control-Allow-Origin', value: '*' },
  { key: 'Access-Control-Allow-Methods', value: 'GET, POST, PATCH, DELETE, OPTIONS' },
  { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The project sits under a Desktop folder that has its own lockfile.
  // Pin the workspace root so builds only trace this project.
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [
      { source: '/api/capture', headers: CORS_HEADERS },
      { source: '/api/items/:id', headers: CORS_HEADERS },
      { source: '/api/extension/:path*', headers: CORS_HEADERS },
    ];
  },
};

export default nextConfig;
