/** @type {import('next').NextConfig} */

// Demo build: sample data answered in the browser, no backend (see lib/demo/).
const isDemo = process.env.NEXT_PUBLIC_DEMO === '1'

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://cdn.jsdelivr.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      isDemo
        // No backend and no Vapi. The mock worker re-fetches fonts, images and flag icons, so it needs their hosts here.
        ? "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://framerusercontent.com https://purecatamphetamine.github.io"
        : "connect-src 'self' http://localhost:8000 ws://localhost:8000 https://calleem-backend.aghzx2xe6ajmt.eu-west-3.cs.amazonlightsail.com https://*.onrender.com wss://*.onrender.com https://calleem.tech wss://calleem.tech https://*.vapi.ai wss://*.vapi.ai https://*.daily.co wss://*.daily.co http://localhost:3000 ws://localhost:3000",
      "worker-src 'self' blob:",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
]

const nextConfig = {
  // Always defined, so the bundler can drop the demo code from a normal build.
  // The demo never calls a real server: its API address is a path only the mock worker answers.
  env: {
    NEXT_PUBLIC_DEMO: isDemo ? '1' : '',
    ...(isDemo && { NEXT_PUBLIC_API_URL: '/demo-api' }),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  output: 'standalone',
  async rewrites() {
    if (isDemo) return [];
    // For server-side rewrites in Docker, use API_URL (backend service name)
    // For client-side, NEXT_PUBLIC_API_URL will be used directly
    // Priority: API_URL (Docker internal) > NEXT_PUBLIC_API_URL > localhost
    const backendUrl = process.env.API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:8000';

    // Check for placeholder URLs
    if (backendUrl.includes('your-railway-url')) {
      console.warn('⚠️  API URL contains placeholder value. Please set NEXT_PUBLIC_API_URL in Vercel environment variables.');
    }

    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ]
  },
  async redirects() {
    // The platform admin console only runs locally (scripts/admin_console.py sets
    // ADMIN_UI_ENABLED=true); public deployments send /admin back to the home page.
    const adminRedirects = process.env.ADMIN_UI_ENABLED === 'true' ? [] : [
      { source: '/admin', destination: '/', permanent: false },
      { source: '/admin/:path*', destination: '/', permanent: false },
    ];
    // The demo opens on its own entry page instead of the marketing site.
    const demoRedirects = isDemo ? [
      { source: '/', destination: '/login', permanent: false },
      { source: '/signup', destination: '/login', permanent: false },
    ] : [];
    return [
      ...demoRedirects,
      ...adminRedirects,
      {
        source: '/dashboard/voice-agent/settings',
        destination: '/dashboard/settings/ai',
        permanent: true,
      },
      {
        source: '/dashboard/settings/services',
        destination: '/dashboard/services',
        permanent: true,
      },
      {
        source: '/dashboard/integrations',
        destination: '/dashboard/settings/api-keys',
        permanent: true,
      },
    ];
  },
}

export default nextConfig
