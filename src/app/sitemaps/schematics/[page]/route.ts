import { publicEnv } from "@/lib/config";
import { getSitemapPage } from "@/lib/data/schematics";

function escapeXml(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

/** /sitemaps/schematics/0.xml, 1.xml, …: listed in robots.txt. */
export async function GET(_request: Request, ctx: RouteContext<"/sitemaps/schematics/[page]">) {
  const { page } = await ctx.params;
  const match = /^(\d{1,4})\.xml$/.exec(page);
  if (!match) return new Response("Not found", { status: 404 });

  const rows = await getSitemapPage(Number(match[1]));
  const base = publicEnv.siteUrl.replace(/\/$/, "");
  const urls = rows
    .map(
      (r) =>
        `<url><loc>${escapeXml(`${base}/schematics/${r.slug}`)}</loc><lastmod>${new Date(r.updated_at).toISOString()}</lastmod></url>`,
    )
    .join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } },
  );
}
