import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack: (config, { dev }) => {
    if (dev) {
      // The SQLite database lives in ./data and changes on every trip mutation.
      // Without this, webpack treats the WAL file as a source change and forces
      // a full page reload right after each save, losing the current UI state.
      config.watchOptions = {
        ...config.watchOptions,
        // Same defaults as Next (node_modules, .git, .next) plus the local database.
        ignored: /(^|[\\/])(?:data|node_modules|\.next|\.git)([\\/]|$)/,
      };
    }
    return config;
  },
};

export default nextConfig;
