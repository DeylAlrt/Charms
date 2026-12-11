import type { NextConfig } from "next";
import { PICTURES_URL } from "./src/lib/supabaseConfig";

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
