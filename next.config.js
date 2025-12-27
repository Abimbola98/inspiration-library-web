/** @type {import('next').NextConfig} */
const nextConfig = {
  // Configure allowed image domains
  // Next.js optimizes images, but needs to know which external domains are allowed
  images: {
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
