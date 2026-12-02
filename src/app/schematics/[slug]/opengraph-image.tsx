import { ImageResponse } from "next/og";
import { getSchematic } from "@/lib/data/schematics";
import { FORMAT_LABELS } from "@/lib/schematic/parse";
import { formatCompact } from "@/lib/utils";

export const alt = "Minecraft schematic on Blockprint";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Fetch the cover ourselves and inline it, so a slow or missing image can
 * never break the share card. The renderer reads PNG and JPEG only.
 */
async function coverDataUrl(urls: (string | null)[]) {
  for (const url of urls) {
    if (!url) continue;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !/^image\/(png|jpe?g)/.test(type)) continue;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength > 4 * 1024 * 1024) continue;
      return `data:${type.split(";")[0]};base64,${Buffer.from(bytes).toString("base64")}`;
    } catch {
      // try the next image
    }
  }
  return null;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getSchematic(slug).catch(() => null);

  const bg = "#0d1311";
  const green = "#5fd16a";
  const cube = (
    <svg width="44" height="44" viewBox="0 0 32 32">
      <path d="M16 3 28 10 16 17 4 10Z" fill={green} />
      <path d="M4 10 16 17V30L4 23Z" fill="#3f9f49" />
      <path d="M28 10 16 17V30L28 23Z" fill="#2c7535" />
    </svg>
  );

  if (!s) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 20, background: bg, color: "white", fontSize: 64, fontWeight: 700 }}>
          {cube} Blockprint
        </div>
      ),
      size,
    );
  }

  const image = await coverDataUrl([...s.imageUrls.slice(0, 2), s.previewUrl]);
  const stats = [
    [`${s.size.x}×${s.size.y}×${s.size.z}`, "size"],
    [s.blockCount === null ? "—" : formatCompact(s.blockCount), "blocks"],
    [formatCompact(s.downloads), "downloads"],
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: bg, color: "white" }}>
        <div style={{ width: 560, height: "100%", display: "flex", background: "#1d2b3a", alignItems: "center", justifyContent: "center" }}>
          {image ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <img src={image} width={560} height={630} style={{ objectFit: "cover", imageRendering: "pixelated" }} />
          ) : (
            <div style={{ display: "flex", transform: "scale(4)" }}>{cube}</div>
          )}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 48px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", gap: 12 }}>
              <span style={{ background: "#1f2a25", borderRadius: 999, padding: "6px 16px", fontSize: 24 }}>
                {FORMAT_LABELS[s.format]}
              </span>
              {s.mcVersion && (
                <span style={{ background: "#1f2a25", borderRadius: 999, padding: "6px 16px", fontSize: 24 }}>{`Java ${s.mcVersion}`}</span>
              )}
            </div>
            <div style={{ fontSize: s.title.length > 40 ? 52 : 64, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.5 }}>
              {s.title.length > 80 ? `${s.title.slice(0, 78)}…` : s.title}
            </div>
            {s.owner && <div style={{ display: "flex", fontSize: 28, color: "#94a39b" }}>{`by ${s.owner.displayName ?? s.owner.username}`}</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
            <div style={{ display: "flex", gap: 40 }}>
              {stats.map(([value, label]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 40, fontWeight: 700, color: green }}>{value}</span>
                  <span style={{ fontSize: 22, color: "#94a39b" }}>{label}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 600 }}>
              {cube} Blockprint
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
