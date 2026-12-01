import Link from "next/link";
import { DownloadIcon, HeartIcon, RulerIcon } from "lucide-react";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { SchematicCover } from "@/components/schematic-cover";
import type { SchematicCardData } from "@/lib/data/types";
import { formatCompact } from "@/lib/utils";

export const FORMAT_SHORT = {
  litematic: ".litematic",
  schem: ".schem",
  schematic: ".schematic",
  nbt: ".nbt",
} as const;

export function SchematicCard({ item, priority }: { item: SchematicCardData; priority?: boolean }) {
  const owner = item.owner;
  return (
    <Card className="group gap-0 overflow-hidden rounded-2xl py-0 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
      <Link href={`/schematics/${item.slug}`} className="block" prefetch={priority ? true : undefined}>
        <AspectRatio ratio={4 / 3} className="overflow-hidden bg-muted">
          <SchematicCover
            src={item.coverUrl}
            alt={item.title}
            seed={item.slug}
            size={item.size}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute top-2 left-2 flex gap-1.5">
            <Badge variant="secondary" className="bg-background/80 font-mono backdrop-blur">
              {FORMAT_SHORT[item.format]}
            </Badge>
            {item.mcVersion && (
              <Badge variant="secondary" className="bg-background/80 backdrop-blur">
                {item.mcVersion}
              </Badge>
            )}
          </div>
        </AspectRatio>
      </Link>
      <CardContent className="flex flex-col gap-1.5 px-4 pt-3">
        <Link href={`/schematics/${item.slug}`} className="line-clamp-1 font-medium hover:underline">
          {item.title}
        </Link>
        <div className="flex min-w-0 items-center gap-3 text-xs whitespace-nowrap text-muted-foreground">
          <span className="flex shrink-0 items-center gap-1">
            <RulerIcon className="size-3.5" />
            {item.size.x}×{item.size.y}×{item.size.z}
          </span>
          {item.blockCount !== null && <span className="shrink-0">{formatCompact(item.blockCount)} blocks</span>}
          {item.category && <span className="min-w-0 truncate">{item.category.name}</span>}
        </div>
      </CardContent>
      <CardFooter className="mt-3 flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
        {owner ? (
          <Link href={`/u/${owner.username}`} className="flex min-w-0 items-center gap-2 hover:text-foreground">
            <Avatar className="size-5">
              {owner.avatarUrl && <AvatarImage src={owner.avatarUrl} alt="" />}
              <AvatarFallback className="text-[10px]">{owner.username.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="truncate">{owner.displayName ?? owner.username}</span>
          </Link>
        ) : (
          <span />
        )}
        <div className="flex shrink-0 items-center gap-3">
          <span className="flex items-center gap-1" title="Downloads">
            <DownloadIcon className="size-3.5" />
            {formatCompact(item.downloads)}
          </span>
          <span className="flex items-center gap-1" title="Likes">
            <HeartIcon className="size-3.5" />
            {formatCompact(item.likes)}
          </span>
        </div>
      </CardFooter>
    </Card>
  );
}

export function SchematicGrid({ items, priority = 0 }: { items: SchematicCardData[]; priority?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item, i) => (
        <SchematicCard key={item.id} item={item} priority={i < priority} />
      ))}
    </div>
  );
}
