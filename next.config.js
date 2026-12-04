/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: { unoptimized: true },
  // Lets a production build run next to the dev server without sharing .next (QA builds).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // pg is loaded at runtime on the server (new UI test database), not bundled.
  experimental: { serverComponentsExternalPackages: ['pg'] },
  // Standalone design-preview deploy: send the home page to the preview site.
  async redirects() {
    return process.env.NEXT_PUBLIC_UI_PREVIEW === '1'
      ? [{ source: '/', destination: '/ui-preview', permanent: false }]
      : [];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://*.monday.com https://*.firebaseio.com https://*.googleapis.com https://*.firebase.google.com https://api.monday.com; frame-ancestors 'none';",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
