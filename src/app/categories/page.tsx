import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BentoCard, BentoGrid } from "@/components/bento";
import { CategoryIcon } from "@/components/category-icon";
import { getCategories } from "@/lib/data/schematics";
import { cn, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Categories", description: "Browse Minecraft schematics by category." };

// Bento rhythm: a few wide tiles break up the grid.
const SPANS = ["lg:col-span-6 lg:row-span-2", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3"];

export default async function CategoriesPage() {
  const categories = await getCategories().catch(() => []);
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
        <p className="text-muted-foreground">Pick a theme and dive in.</p>
      </div>
      <BentoGrid>
        {categories.map((c, i) => (
          <BentoCard key={c.slug} className={cn("group md:col-span-3", SPANS[i % SPANS.length])}>
            <Link href={`/schematics?category=${c.slug}`} className="absolute inset-0 z-10" aria-label={c.name} />
            <CardHeader className="h-full justify-between gap-6">
              <div className="flex items-start justify-between">
                <div className={cn("rounded-xl bg-primary/10 p-3 text-primary", i === 0 && "p-4")}>
                  <CategoryIcon icon={c.icon} className={i === 0 ? "size-8" : "size-6"} />
                </div>
                <ArrowRightIcon className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
              </div>
              <div className="flex flex-col gap-1">
                <CardTitle className={i === 0 ? "text-2xl" : "text-lg"}>{c.name}</CardTitle>
                <CardDescription>{c.description}</CardDescription>
                <span className="text-sm font-medium text-primary">{formatNumber(c.total)} schematics</span>
              </div>
            </CardHeader>
          </BentoCard>
        ))}
      </BentoGrid>
    </div>
  );
}
