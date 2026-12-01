import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PackageSearchIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { BrowseFilters } from "@/components/browse-filters";
import { PaginationNav } from "@/components/pagination-nav";
import { SchematicGrid } from "@/components/schematic-card";
import { SchematicGridSkeleton } from "@/components/schematic-grid-skeleton";
import { browseSchematics, getCategories } from "@/lib/data/schematics";
import { SORTS, type BrowseParams, type SortKey } from "@/lib/data/types";
import { SCHEMATIC_FORMATS, type SchematicFormat } from "@/lib/schematic/parse";
import { formatNumber } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Browse schematics",
  description: "Search and filter Minecraft schematics by category, format, version and blocks used.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function toParams(sp: SearchParams): BrowseParams {
  const format = one(sp.format);
  const sort = one(sp.sort);
  return {
    q: one(sp.q),
    category: one(sp.category),
    format: SCHEMATIC_FORMATS.includes(format as SchematicFormat) ? (format as SchematicFormat) : undefined,
    version: one(sp.version),
    tag: one(sp.tag),
    block: one(sp.block),
    sort: sort && sort in SORTS ? (sort as SortKey) : "new",
    page: Number(one(sp.page)) || 1,
  };
}

export default function BrowsePage({ searchParams }: PageProps<"/schematics">) {
  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[17rem_1fr]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Card className="rounded-2xl">
          <CardContent>
            <Suspense fallback={<FiltersSkeleton />}>
              <Filters />
            </Suspense>
          </CardContent>
        </Card>
      </aside>
      <div className="flex min-w-0 flex-col gap-5">
        <Suspense
          fallback={
            <>
              <Skeleton className="h-8 w-64" />
              <SchematicGridSkeleton count={12} />
            </>
          }
        >
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Filters() {
  const categories = await getCategories().catch(() => []);
  return <BrowseFilters categories={categories} />;
}

function FiltersSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const params = toParams(sp);
  const [result, categories] = await Promise.all([browseSchematics(params), getCategories().catch(() => [])]);
  const category = categories.find((c) => c.slug === params.category);

  const hrefFor = (page: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const s = one(v);
      if (s && k !== "page") next.set(k, s);
    }
    if (page > 1) next.set("page", String(page));
    const qs = next.toString();
    return qs ? `/schematics?${qs}` : "/schematics";
  };

  const without = (key: string) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const s = one(v);
      if (s && k !== key && k !== "page") next.set(k, s);
    }
    const qs = next.toString();
    return qs ? `/schematics?${qs}` : "/schematics";
  };

  const chips = [
    params.q && { key: "q", label: `“${params.q}”` },
    category && { key: "category", label: category.name },
    params.format && { key: "format", label: `.${params.format}` },
    params.version && { key: "version", label: params.version },
    params.tag && { key: "tag", label: `#${params.tag}` },
    params.block && { key: "block", label: `uses ${params.block}` },
  ].filter(Boolean) as { key: string; label: string }[];

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{category?.name ?? "All schematics"}</h1>
          <span className="text-sm text-muted-foreground">
            {formatNumber(result.total)} result{result.total === 1 ? "" : "s"} · {SORTS[params.sort ?? "new"]}
          </span>
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <Badge key={c.key} variant="secondary" asChild>
                <Link href={without(c.key)} aria-label={`Remove filter ${c.label}`}>
                  {c.label}
                  <XIcon />
                </Link>
              </Badge>
            ))}
          </div>
        )}
      </div>

      {result.items.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageSearchIcon />
            </EmptyMedia>
            <EmptyTitle>No schematics found</EmptyTitle>
            <EmptyDescription>Try a different search, or loosen your filters.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href="/schematics">Clear filters</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <SchematicGrid items={result.items} priority={4} />
      )}

      <PaginationNav page={result.page} pageCount={result.pageCount} hrefFor={hrefFor} />
    </>
  );
}
