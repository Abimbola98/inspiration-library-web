/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Serve images straight from R2 instead of routing every request through
    // the Next.js/Vercel image optimizer. The public `pub-*.r2.dev` domain
    // rate-limits bursts, so funneling all ~4,000 images (grid + lightbox)
    // through the optimizer — which fetches each original server-side — caused
    // many to stall or fail to load. Direct browser loads are throttled and
    // cached by the browser and work reliably.
    //
    // To re-enable optimization later, bind a custom domain to the R2 bucket
    // (a real CDN with no rate limit) and set `unoptimized: false`.
    unoptimized: true,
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
