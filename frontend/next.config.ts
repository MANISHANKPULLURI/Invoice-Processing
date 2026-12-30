import type { NextConfig } from 'next';
import path from 'node:path';

const apiTarget = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  output: 'standalone',
  devIndicators: false,
  experimental: {
    proxyClientMaxBodySize: '60mb',
  },
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  /**
   * Forwards API and health calls to the backend so one public URL serves both apps.
   */
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${apiTarget}/api/:path*` },
      { source: '/health', destination: `${apiTarget}/health` },
    ];
  },
};

export default nextConfig;
