"use client";

import { useState } from "react";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { SchematicCover } from "@/components/schematic-cover";
import { cn } from "@/lib/utils";

export function Gallery({
  images,
  title,
  seed,
  size,
}: {
  images: { src: string; pixelated?: boolean }[];
  title: string;
  seed: string;
  size: { x: number; y: number; z: number };
}) {
  const [active, setActive] = useState(0);
  const current = images[active];
  return (
    <div className="flex flex-col gap-3">
      <AspectRatio ratio={16 / 10} className="overflow-hidden rounded-xl bg-muted">
        <SchematicCover
          src={current?.src ?? null}
          pixelated={current?.pixelated}
          alt={title}
          seed={seed}
          size={size}
          className={current?.pixelated ? "object-contain" : undefined}
        />
      </AspectRatio>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1}`}
              aria-current={i === active}
              className={cn(
                "relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-colors",
                i === active ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt="" className={cn("size-full object-cover", img.pixelated && "[image-rendering:pixelated]")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
