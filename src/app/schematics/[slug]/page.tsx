import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  BlocksIcon,
  BoxIcon,
  CalendarIcon,
  DownloadIcon,
  EyeOffIcon,
  FileIcon,
  FlagIcon,
  HashIcon,
  LayersIcon,
  MessageSquareIcon,
  MoveHorizontalIcon,
  MoveUpIcon,
  MoveDiagonalIcon,
  UserIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BentoCard, BentoGrid } from "@/components/bento";
import { Comments } from "@/components/comments";
import { CopyButton } from "@/components/copy-button";
import { SchematicMedia } from "@/components/schematic-media";
import { LikeButton } from "@/components/like-button";
import { MaterialsTable } from "@/components/materials-table";
import { OwnerActions } from "@/components/owner-actions";
import { ReportDialog } from "@/components/report-dialog";
import { TimeAgo } from "@/components/time-ago";
import { FORMAT_SHORT, SchematicGrid } from "@/components/schematic-card";
import { hasLiked } from "@/app/actions";
import { getViewer } from "@/lib/auth";
import { getCategories, getComments, getMoreFromOwner, getSchematic } from "@/lib/data/schematics";
import type { SchematicDetail } from "@/lib/data/types";
import { FORMAT_LABELS } from "@/lib/schematic/parse";
import { formatBytes, formatCompact, formatNumber } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/schematics/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const s = await getSchematic(slug);
  if (!s) return { title: "Schematic not found" };
  const description =
    s.description.slice(0, 160) ||
    `${s.size.x}×${s.size.y}×${s.size.z} ${FORMAT_LABELS[s.format]} schematic${s.mcVersion ? ` for Minecraft ${s.mcVersion}` : ""}.`;
  return {
    title: s.title,
    description,
    robots: s.status === "unlisted" ? { index: false } : undefined,
    openGraph: { title: s.title, description, type: "article" },
    twitter: { card: "summary_large_image", title: s.title, description },
  };
}

export default function SchematicPage({ params }: PageProps<"/schematics/[slug]">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getSchematic(slug);
  if (!s) notFound();

  const images = [
    ...s.imageUrls.map((src) => ({ src })),
    ...(s.previewUrl ? [{ src: s.previewUrl, pixelated: true }] : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/schematics">Schematics</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {s.category && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href={`/schematics?category=${s.category.slug}`}>{s.category.name}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
            </>
          )}
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="line-clamp-1">{s.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <BentoGrid>
        {/* Gallery */}
        <BentoCard className="p-0 md:col-span-6 lg:col-span-8 lg:row-span-3">
          <CardContent className="p-3">
            <SchematicMedia modelUrl={s.modelUrl} images={images} title={s.title} seed={s.slug} size={s.size} />
          </CardContent>
        </BentoCard>

        {/* Summary + actions */}
        <BentoCard className="md:col-span-6 lg:col-span-4 lg:row-span-2">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary" className="font-mono">{FORMAT_SHORT[s.format]}</Badge>
              {s.mcVersion && <Badge variant="secondary">Java {s.mcVersion}</Badge>}
              {s.status === "unlisted" && (
                <Badge variant="outline" className="gap-1">
                  <EyeOffIcon className="size-3" /> Unlisted
                </Badge>
              )}
            </div>
            <CardTitle className="text-2xl leading-tight font-semibold tracking-tight">{s.title}</CardTitle>
            {s.owner && (
              <Link href={`/u/${s.owner.username}`} className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <Avatar className="size-6">
                  {s.owner.avatarUrl && <AvatarImage src={s.owner.avatarUrl} alt="" />}
                  <AvatarFallback className="text-[10px]">{s.owner.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                {s.owner.displayName ?? s.owner.username}
                <span>· <TimeAgo iso={s.createdAt} /></span>
              </Link>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Downloads" value={formatCompact(s.downloads)} />
              <MiniStat label="Likes" value={formatCompact(s.likes)} />
              <MiniStat label="Blocks" value={s.blockCount === null ? "—" : formatCompact(s.blockCount)} />
            </div>
            <Button size="lg" className="w-full" asChild>
              <a href={`/api/schematics/${s.id}/download`} rel="nofollow">
                <DownloadIcon /> Download {FORMAT_SHORT[s.format]}
                <span className="ml-auto font-normal opacity-80">{formatBytes(s.fileSize)}</span>
              </a>
            </Button>
            <div className="flex flex-wrap gap-2">
              <Suspense fallback={<Skeleton className="h-9 w-20" />}>
                <ViewerLike s={s} />
              </Suspense>
              <CopyButton
                value={`/schematics/${s.slug}`}
                label="Copy link"
                toastMessage="Link copied"
                size="default"
              />
              <Suspense fallback={null}>
                <ViewerReport s={s} />
              </Suspense>
            </div>
            <Suspense fallback={null}>
              <ViewerOwnerTools s={s} />
            </Suspense>
          </CardContent>
        </BentoCard>

        {/* Specs */}
        <BentoCard className="md:col-span-6 lg:col-span-4">
          <CardHeader>
            <CardTitle>Dimensions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2">
            <Dim icon={<MoveHorizontalIcon />} axis="Width (X)" value={s.size.x} />
            <Dim icon={<MoveUpIcon />} axis="Height (Y)" value={s.size.y} />
            <Dim icon={<MoveDiagonalIcon />} axis="Length (Z)" value={s.size.z} />
          </CardContent>
        </BentoCard>

        {/* Materials */}
        <BentoCard className="md:col-span-6 lg:col-span-8 lg:row-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BlocksIcon className="size-5 text-primary" /> Materials list
            </CardTitle>
            <CardDescription>
              {s.materials.length > 0
                ? `${formatNumber(s.blockCount ?? 0)} blocks across ${s.materials.length} block types`
                : "Block counts aren’t available for this file format."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {s.materials.length > 0 ? (
              <MaterialsTable materials={s.materials} title={s.title} />
            ) : (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BoxIcon />
                  </EmptyMedia>
                  <EmptyTitle>No materials list</EmptyTitle>
                  <EmptyDescription>Legacy MCEdit files use numeric block ids that can’t be named reliably.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </BentoCard>

        {/* Technical details */}
        <BentoCard className="md:col-span-6 lg:col-span-4 lg:row-span-2">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <Row icon={<FileIcon />} label="Format" value={`${FORMAT_LABELS[s.format]} (.${s.format})`} />
            <Row icon={<BoxIcon />} label="Volume" value={`${formatNumber(s.volume)} blocks`} />
            <Row icon={<LayersIcon />} label="Regions" value={formatNumber(s.regionCount)} />
            {s.dataVersion && <Row icon={<HashIcon />} label="Data version" value={String(s.dataVersion)} />}
            {s.originalAuthor && <Row icon={<UserIcon />} label="Author in file" value={s.originalAuthor} />}
            <Row icon={<CalendarIcon />} label="Uploaded" value={new Date(s.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })} />
            <Separator />
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">File</span>
              <span className="truncate font-mono text-xs" title={s.fileName}>{s.fileName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="truncate font-mono text-xs text-muted-foreground">sha256 {s.sha256.slice(0, 16)}…</span>
                </TooltipTrigger>
                <TooltipContent className="font-mono">{s.sha256}</TooltipContent>
              </Tooltip>
              <CopyButton value={s.sha256} label="" toastMessage="Checksum copied" size="icon-sm" variant="ghost" aria-label="Copy checksum" />
            </div>
          </CardContent>
        </BentoCard>

        {/* Description */}
        <BentoCard className="md:col-span-6 lg:col-span-8">
          <CardHeader>
            <CardTitle>About this build</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {s.description || "No description provided."}
            </p>
            {s.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {s.tags.map((t) => (
                  <Badge key={t} variant="outline" asChild>
                    <Link href={`/schematics?tag=${encodeURIComponent(t)}`}>#{t}</Link>
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </BentoCard>

        {/* Comments */}
        <BentoCard className="md:col-span-6 lg:col-span-12" id="comments">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareIcon className="size-5 text-primary" /> Comments
              {s.commentCount > 0 && <span className="text-sm font-normal text-muted-foreground">({formatNumber(s.commentCount)})</span>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-24" />}>
              <CommentsSection s={s} />
            </Suspense>
          </CardContent>
        </BentoCard>
      </BentoGrid>

      {s.owner && (
        <Suspense fallback={null}>
          <MoreFromOwner ownerId={s.owner.id} excludeId={s.id} name={s.owner.displayName ?? s.owner.username} username={s.owner.username} />
        </Suspense>
      )}
    </div>
  );
}

async function ViewerReport({ s }: { s: SchematicDetail }) {
  const viewer = await getViewer();
  if (viewer && viewer.id === s.owner?.id) return null;
  return (
    <ReportDialog schematicId={s.id} signedIn={Boolean(viewer)} loginHref={`/login?next=/schematics/${s.slug}`}>
      <Button variant="ghost" className="text-muted-foreground">
        <FlagIcon /> Report
      </Button>
    </ReportDialog>
  );
}

async function CommentsSection({ s }: { s: SchematicDetail }) {
  const [viewer, comments] = await Promise.all([getViewer(), getComments(s.id).catch(() => [])]);
  return (
    <Comments
      schematicId={s.id}
      slug={s.slug}
      comments={comments}
      viewer={viewer ? { id: viewer.id, username: viewer.username, avatarUrl: viewer.avatarUrl } : null}
      canModerate={Boolean(viewer && (viewer.isAdmin || viewer.id === s.owner?.id))}
    />
  );
}

async function ViewerLike({ s }: { s: SchematicDetail }) {
  const viewer = await getViewer();
  const liked = viewer ? await hasLiked(s.id) : false;
  return <LikeButton schematicId={s.id} slug={s.slug} initialLiked={liked} initialCount={s.likes} signedIn={Boolean(viewer)} />;
}

async function ViewerOwnerTools({ s }: { s: SchematicDetail }) {
  const viewer = await getViewer();
  if (!viewer || (viewer.id !== s.owner?.id && !viewer.isAdmin)) return null;
  const categories = await getCategories().catch(() => []);
  return (
    <>
      <Separator />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">You own this schematic</span>
        <OwnerActions
          schematicId={s.id}
          categories={categories}
          initial={{
            title: s.title,
            description: s.description,
            categorySlug: s.category?.slug ?? null,
            tags: s.tags.join(", "),
            mcVersion: s.mcVersion,
            status: s.status === "unlisted" ? "unlisted" : "published",
          }}
        />
      </div>
    </>
  );
}

async function MoreFromOwner({ ownerId, excludeId, name, username }: { ownerId: string; excludeId: string; name: string; username: string }) {
  const items = await getMoreFromOwner(ownerId, excludeId);
  if (items.length === 0) return null;
  return (
    <section className="mt-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight">More from {name}</h2>
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/u/${username}`}>View profile</Link>
        </Button>
      </div>
      <SchematicGrid items={items} />
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/40 px-2 py-2">
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function Dim({ icon, axis, value }: { icon: React.ReactNode; axis: string; value: number }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border bg-muted/40 p-3 text-center [&_svg]:size-4 [&_svg]:text-primary">
      {icon}
      <span className="text-xl font-semibold tabular-nums">{formatNumber(value)}</span>
      <span className="text-[11px] text-muted-foreground">{axis}</span>
    </div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-muted-foreground [&_svg]:size-4">
        {icon}
        {label}
      </span>
      <span className="truncate text-right font-medium">{value}</span>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-5 w-64" />
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="aspect-[16/10] rounded-2xl lg:col-span-8" />
        <Skeleton className="h-96 rounded-2xl lg:col-span-4" />
      </div>
    </div>
  );
}
