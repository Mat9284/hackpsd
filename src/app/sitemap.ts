import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/config";
import { getCategories } from "@/lib/data/schematics";

/** Fixed pages and categories. Schematics live in /sitemaps/schematics/N.xml. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv.siteUrl.replace(/\/$/, "");
  const categories = await getCategories().catch(() => []);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/schematics`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/categories`, changeFrequency: "weekly", priority: 0.6 },
    ...categories.map((c) => ({
      url: `${base}/schematics?category=${c.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
