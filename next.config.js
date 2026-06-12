/** @type {import('next').NextConfig} */
const nextConfig = {
  // Configure allowed image domains
  // Next.js optimizes images, but needs to know which external domains are allowed
  images: {
    // Cache optimized images for 31 days. R2 serves images with short/no
    // cache headers, and without this every request re-runs optimization.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.r2.dev',  // Allows any R2 public URL
      },
      {
        protocol: 'https',
        hostname: '**.cloudflarestorage.com',
      },
    ],
  },
};

module.exports = nextConfig;
