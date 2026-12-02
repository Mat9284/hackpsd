import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/config";
import { getSitemapPageCount } from "@/lib/data/schematics";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = publicEnv.siteUrl.replace(/\/$/, "");
  const pages = await getSitemapPageCount().catch(() => 0);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/admin", "/dashboard", "/settings", "/upload", "/login"],
    },
    sitemap: [
      `${base}/sitemap.xml`,
      ...Array.from({ length: pages }, (_, i) => `${base}/sitemaps/schematics/${i}.xml`),
    ],
  };
}
