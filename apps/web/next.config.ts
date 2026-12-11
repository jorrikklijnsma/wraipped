import path from 'node:path';
import type { NextConfig } from 'next';

// Everything on wraipped.com is static: exports are read in the visitor's browser, never on a server.
const config: NextConfig = {
  transpilePackages: ['@wraipped/core', '@wraipped/player'],
  turbopack: { root: path.join(__dirname, '../..') },
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};

export default config;
