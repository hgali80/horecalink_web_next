/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/api/admin/products/export": [
      "./app/lib/server/templates/horecalink_product_import_v1.xlsx",
    ],
  },
  async redirects() {
    const { getEquipmentRedirects } = await import("./app/lib/catalog/equipmentCatalog.js");
    return [
      ...['paslanmaz','stainless-steel'].flatMap(group=>['servis-hatlari','serving-lines'].flatMap(key=>[
        {source:'/catalog/'+group+'/'+key,destination:'/catalog/display-service/serving-lines',statusCode:301},
        {source:'/catalog/'+group+'/'+key+'/:sub',destination:'/catalog/display-service/serving-lines/line-modules',statusCode:301}
      ])),
      {source:'/catalog/equipment/display-and-service-equipment/:rest*',destination:'/catalog/display-service',statusCode:301},
      ...getEquipmentRedirects()
    ];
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
