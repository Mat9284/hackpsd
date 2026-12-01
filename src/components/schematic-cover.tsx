import { BoxIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function hue(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * Cover image, or a generated voxel placeholder when the schematic has no
 * screenshot or embedded thumbnail.
 */
export function SchematicCover({
  src,
  alt,
  seed,
  size,
  className,
  pixelated,
}: {
  src: string | null;
  alt: string;
  seed: string;
  size?: { x: number; y: number; z: number };
  className?: string;
  pixelated?: boolean;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- storage URLs vary by provider
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn("size-full object-cover", pixelated && "[image-rendering:pixelated]", className)}
      />
    );
  }
  const h = hue(seed);
  return (
    <div
      role="img"
      aria-label={alt}
      className={cn("bg-voxel-grid relative flex size-full items-center justify-center", className)}
      style={{
        backgroundColor: `oklch(0.35 0.06 ${h})`,
        backgroundImage: `radial-gradient(circle at 30% 20%, oklch(0.55 0.12 ${h} / 0.55), transparent 60%), linear-gradient(to right, oklch(1 0 0 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, oklch(1 0 0 / 0.06) 1px, transparent 1px)`,
        backgroundSize: "auto, 20px 20px, 20px 20px",
      }}
    >
      <div className="flex flex-col items-center gap-2 text-white/85">
        <BoxIcon className="size-10" strokeWidth={1.25} />
        {size && (
          <span className="font-mono text-xs">
            {size.x}×{size.y}×{size.z}
          </span>
        )}
      </div>
    </div>
  );
}
