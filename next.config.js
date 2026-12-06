/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/api/admin/products/export": [
      "./app/lib/server/templates/horecalink_product_import_v1.xlsx",
    ],
  },
  async redirects() {
    const { COPPER_CATEGORY, COPPER_SERVING, LEGACY_COPPER_SERVING } = await import("./app/data/copperCatalog.js");
    const destination = `/catalog/equipment/${COPPER_CATEGORY}/${COPPER_SERVING}`;
    return LEGACY_COPPER_SERVING.flatMap((alias) => ["equipment", "ekipman"].flatMap((group) => [
        COPPER_CATEGORY,
        "bakir-urunler-ve-sunum-ekipmanlari",
        "bakir-urunler",
      ].map((category) => ({
        source: `/catalog/${group}/${category}/${alias}`,
        destination,
        permanent: true,
      }))));
  },

  async headers() {
    return [{ source: "/sw.js", headers: [
      { key: "Content-Type", value: "application/javascript; charset=utf-8" },
      { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
    ] }];
  },

  eslint: {
    ignoreDuringBuilds: true,
  },

  typescript: {
    ignoreBuildErrors: true,
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/v0/b/**",
      },
    ],
  },
};

module.exports = nextConfig;
