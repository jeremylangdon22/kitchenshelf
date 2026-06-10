import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  transpilePackages: ['@gourmise/ui'],
  async redirects() {
    return [
      { source: '/', destination: '/recipes', permanent: false },
    ]
  },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3002'
    return [
      { source: '/trpc/:path*', destination: `${apiUrl}/trpc/:path*` },
    ]
  },
};

export default nextConfig;
