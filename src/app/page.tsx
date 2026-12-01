import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRightIcon,
  BlocksIcon,
  DownloadIcon,
  FileBoxIcon,
  FlameIcon,
  HeartIcon,
  PackageIcon,
  SparklesIcon,
  UploadIcon,
  UsersIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { BentoCard, BentoGrid } from "@/components/bento";
import { CategoryIcon } from "@/components/category-icon";
import { SchematicCover } from "@/components/schematic-cover";
import { FORMAT_SHORT, SchematicGrid } from "@/components/schematic-card";
import { SchematicGridSkeleton } from "@/components/schematic-grid-skeleton";
import { SearchForm } from "@/components/search-form";
import { browseSchematics, getCategories, getSiteStats } from "@/lib/data/schematics";
import { blockName, formatCompact, formatNumber } from "@/lib/utils";

/** Home data is best-effort: a database hiccup shouldn't take the page down. */
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error(err);
    return fallback;
  }
}

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-8">
      <BentoGrid>
        <HeroTile />
        <Suspense fallback={<BentoCard className="lg:col-span-5 lg:row-span-2"><Skeleton className="mx-5 h-full" /></BentoCard>}>
          <FeaturedTile />
        </Suspense>
        <Suspense fallback={<StatsFallback />}>
          <StatTiles />
        </Suspense>
        <Suspense fallback={<BentoCard className="md:col-span-6 lg:col-span-8 lg:row-span-2" />}>
          <CategoriesTile />
        </Suspense>
        <MaterialsTile />
        <FormatsTile />
      </BentoGrid>

      <Section
        title="Trending"
        icon={<FlameIcon className="size-5 text-orange-500" />}
        href="/schematics?sort=popular"
      >
        <Suspense fallback={<SchematicGridSkeleton count={8} />}>
          <Listing sort="popular" />
        </Suspense>
      </Section>

      <Section title="Fresh uploads" icon={<SparklesIcon className="size-5 text-primary" />} href="/schematics">
        <Suspense fallback={<SchematicGridSkeleton count={8} />}>
          <Listing sort="new" />
        </Suspense>
      </Section>
    </div>
  );
}

function HeroTile() {
  return (
    <BentoCard className="bg-voxel-grid justify-between gap-8 py-8 md:col-span-6 lg:col-span-7 lg:row-span-2">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-primary/20 blur-3xl"
      />
      <CardHeader className="relative gap-4 px-8">
        <Badge variant="outline" className="w-fit gap-1.5 bg-background/60 backdrop-blur">
          <BlocksIcon className="size-3.5" /> Litematica · WorldEdit · Structure blocks
        </Badge>
        <CardTitle className="text-4xl leading-tight font-bold tracking-tight text-balance sm:text-5xl">
          Every build, ready to paste into your world.
        </CardTitle>
        <CardDescription className="max-w-xl text-base text-pretty">
          Browse thousands of Minecraft schematics. Check dimensions and the full materials list before you
          download, then share your own builds with the community.
        </CardDescription>
      </CardHeader>
      <CardContent className="relative flex flex-col gap-4 px-8">
        <SearchForm size="lg" />
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/schematics">
              Browse schematics <ArrowRightIcon />
            </Link>
          </Button>
          <Button asChild variant="outline" className="bg-background/60 backdrop-blur">
            <Link href="/upload">
              <UploadIcon /> Upload a build
            </Link>
          </Button>
        </div>
      </CardContent>
    </BentoCard>
  );
}

async function FeaturedTile() {
  const { items } = await safe(() => browseSchematics({ sort: "popular" }), { items: [] as never[], total: 0, page: 1, pageCount: 1 });
  const top = items[0];
  if (!top) {
    return (
      <BentoCard className="items-center justify-center text-center md:col-span-6 lg:col-span-5 lg:row-span-2">
        <CardHeader className="items-center">
          <PackageIcon className="mx-auto size-10 text-muted-foreground" />
          <CardTitle>No builds yet</CardTitle>
          <CardDescription>Be the first to share a schematic.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/upload">Upload</Link>
          </Button>
        </CardContent>
      </BentoCard>
    );
  }
  return (
    <BentoCard className="group min-h-80 p-0 md:col-span-6 lg:col-span-5 lg:row-span-2">
      <Link href={`/schematics/${top.slug}`} className="absolute inset-0">
        <SchematicCover
          src={top.coverUrl}
          alt={top.title}
          seed={top.slug}
          size={top.size}
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute top-4 left-4">
          <Badge className="gap-1">
            <FlameIcon className="size-3.5" /> Build of the week
          </Badge>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-6 text-white">
          <div className="flex gap-1.5">
            <Badge variant="secondary" className="font-mono">{FORMAT_SHORT[top.format]}</Badge>
            {top.mcVersion && <Badge variant="secondary">{top.mcVersion}</Badge>}
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">{top.title}</h2>
          <div className="flex items-center gap-4 text-sm text-white/80">
            <span>{top.size.x}×{top.size.y}×{top.size.z}</span>
            <span className="flex items-center gap-1"><DownloadIcon className="size-4" />{formatCompact(top.downloads)}</span>
            <span className="flex items-center gap-1"><HeartIcon className="size-4" />{formatCompact(top.likes)}</span>
            {top.owner && <span>by {top.owner.displayName ?? top.owner.username}</span>}
          </div>
        </div>
      </Link>
    </BentoCard>
  );
}

const STAT_TILES = [
  { key: "schematics", label: "Schematics", icon: FileBoxIcon },
  { key: "downloads", label: "Downloads", icon: DownloadIcon },
  { key: "creators", label: "Builders", icon: UsersIcon },
  { key: "blocks", label: "Blocks catalogued", icon: BlocksIcon },
] as const;

async function StatTiles() {
  const stats = await safe(getSiteStats, { schematics: 0, downloads: 0, creators: 0, blocks: 0 });
  return STAT_TILES.map(({ key, label, icon: Icon }) => (
    <BentoCard key={key} className="justify-between md:col-span-3 lg:col-span-3">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardDescription>{label}</CardDescription>
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="size-4" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold tracking-tight tabular-nums" title={formatNumber(stats[key])}>
          {formatCompact(stats[key])}
        </div>
      </CardContent>
    </BentoCard>
  ));
}

function StatsFallback() {
  return STAT_TILES.map(({ key }) => (
    <BentoCard key={key} className="md:col-span-3 lg:col-span-3">
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-16" />
      </CardContent>
    </BentoCard>
  ));
}

async function CategoriesTile() {
  const categories = await safe(getCategories, []);
  return (
    <BentoCard className="md:col-span-6 lg:col-span-8 lg:row-span-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex flex-col gap-1">
          <CardTitle>Categories</CardTitle>
          <CardDescription>From starter homes to tileable redstone</CardDescription>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/categories">
            All <ArrowRightIcon />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="grid flex-1 auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {categories.map((c) => (
          <Link
            key={c.slug}
            href={`/schematics?category=${c.slug}`}
            className="group/cat flex flex-col justify-between gap-3 rounded-xl border bg-muted/40 p-3 transition-colors hover:border-primary/40 hover:bg-accent"
          >
            <div className="w-fit rounded-lg bg-background p-2 text-primary shadow-xs">
              <CategoryIcon icon={c.icon} className="size-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium leading-tight">{c.name}</span>
              <span className="text-xs text-muted-foreground">{formatNumber(c.total)} builds</span>
            </div>
          </Link>
        ))}
      </CardContent>
    </BentoCard>
  );
}

const SAMPLE_MATERIALS = [
  { id: "minecraft:stone_bricks", count: 4210 },
  { id: "minecraft:spruce_planks", count: 2380 },
  { id: "minecraft:deepslate_tiles", count: 1544 },
  { id: "minecraft:spruce_log", count: 822 },
  { id: "minecraft:lantern", count: 96 },
];

function MaterialsTile() {
  const max = SAMPLE_MATERIALS[0].count;
  return (
    <BentoCard className="md:col-span-3 lg:col-span-4">
      <CardHeader>
        <CardTitle>Materials list included</CardTitle>
        <CardDescription>Every upload is scanned block by block, so you know what to gather first.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5">
        {SAMPLE_MATERIALS.map((m) => (
          <div key={m.id} className="flex flex-col gap-1">
            <div className="flex justify-between text-xs">
              <span>{blockName(m.id)}</span>
              <span className="font-mono text-muted-foreground">{formatNumber(m.count)}</span>
            </div>
            <Progress value={(m.count / max) * 100} className="h-1.5" />
          </div>
        ))}
      </CardContent>
    </BentoCard>
  );
}

function FormatsTile() {
  return (
    <BentoCard className="md:col-span-3 lg:col-span-4">
      <CardHeader>
        <CardTitle>Bring any format</CardTitle>
        <CardDescription>We read the file to fill in size, version and block counts for you.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {Object.values(FORMAT_SHORT).map((f) => (
          <Badge key={f} variant="outline" className="font-mono">
            {f}
          </Badge>
        ))}
      </CardContent>
    </BentoCard>
  );
}

function Section({
  title,
  icon,
  href,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          {icon}
          {title}
        </h2>
        <Button variant="ghost" size="sm" asChild>
          <Link href={href}>
            View all <ArrowRightIcon />
          </Link>
        </Button>
      </div>
      {children}
    </section>
  );
}

async function Listing({ sort }: { sort: "popular" | "new" }) {
  const { items } = await safe(() => browseSchematics({ sort }), { items: [] as never[], total: 0, page: 1, pageCount: 1 });
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing here yet.</p>;
  }
  return <SchematicGrid items={items.slice(0, 8)} priority={4} />;
}
