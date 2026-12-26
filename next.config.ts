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
      // navilleracharms.com: the necklace's admin thumbnail is one of the main site's own photos;
      // scannables.scdn.co: the Spotify charms' codes (Orders)
      `img-src 'self' blob: data: ${SUPABASE_URL} https://ik.imagekit.io https://navilleracharms.com https://scannables.scdn.co`,
      // Review clips: the one being added (blob:) and the saved ones (Supabase)
      `media-src 'self' blob: ${SUPABASE_URL}`,
      "font-src 'self'",
      // scannables.scdn.co: downloading a Spotify charm's code (Orders)
      `connect-src 'self' ${SUPABASE_URL} https://scannables.scdn.co`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

// Every other page: shown inside another site only on this site and navilleracharms.com
// (no clickjacking of the checkout), files never guessed as another type, and only
// the site's address (not the page) sent to other sites.
const SITE_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://navilleracharms.com https://www.navilleracharms.com" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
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
      // Pages only: the admin pages have their own (stricter) headers, and the API sends no pages
      { source: '/((?!admin|api).*)', headers: SITE_HEADERS },
      { source: '/order/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/account', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      { source: '/admin', headers: ADMIN_PAGE_HEADERS },
      { source: '/admin/:path*', headers: ADMIN_PAGE_HEADERS },
      { source: '/api/admin/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] },
    ];
  },
  images: {
    remotePatterns: [
      // The shop's own ImageKit account only (any account would let others use this site's image optimizer)
      { protocol: 'https', hostname: 'ik.imagekit.io', pathname: '/mpojoducq/**' },
      { protocol: 'https', hostname: 'bdmblwuvbcfosadnmskv.supabase.co', pathname: '/storage/**' },
    ],
  },
};

export default nextConfig;
