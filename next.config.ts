import type { NextConfig } from "next";
import { PICTURES_URL, SUPABASE_URL } from "./src/lib/supabaseConfig";

// The admin pages: never shown inside another site (clickjacking), never cached,
// no address sent to other sites, and only this site and Supabase may be talked to.
const ADMIN_PAGE_HEADERS = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Cache-Control', value: 'no-store' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' blob: data: ${SUPABASE_URL} https://ik.imagekit.io`,
      "font-src 'self'",
      `connect-src 'self' ${SUPABASE_URL}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  // The photos moved to Supabase: old links (earlier order emails) still lead to them
  async redirects() {
    return [
      { source: '/charms/:path(.*)\\.:ext(png|PNG|jpg|jpeg|webp)', destination: `${PICTURES_URL}/photos/:path.webp`, permanent: true },
    ];
  },
  // The private order links (/order/<code>) must not leak to other sites through the Referer header
  async headers() {
    return [
      { source: '/order/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/account', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      { source: '/admin', headers: ADMIN_PAGE_HEADERS },
      { source: '/admin/:path*', headers: ADMIN_PAGE_HEADERS },
      { source: '/api/admin/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] },
    ];
  },
  images: {
    remotePatterns: [
      // Photos of products added in Supabase with a full link
      { protocol: 'https', hostname: 'ik.imagekit.io', pathname: '/**' },
      { protocol: 'https', hostname: 'bdmblwuvbcfosadnmskv.supabase.co', pathname: '/storage/**' },
    ],
  },
};

export default nextConfig;
