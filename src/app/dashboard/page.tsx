import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PlusIcon, UploadIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TimeAgo } from "@/components/time-ago";
import { FORMAT_SHORT } from "@/components/schematic-card";
import { getViewer } from "@/lib/auth";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatBytes, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "My schematics", robots: { index: false } };

export default function DashboardPage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">My schematics</h1>
          <p className="text-muted-foreground">Everything you’ve uploaded, including unlisted builds.</p>
        </div>
        <Button asChild>
          <Link href="/upload">
            <PlusIcon /> Upload
          </Link>
        </Button>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <MySchematics />
      </Suspense>
    </div>
  );
}

async function MySchematics() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/dashboard");
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("schematics")
    .select("id, slug, title, format, status, download_count, like_count, file_size, created_at")
    .eq("owner_id", viewer.id)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);

  if (data.length === 0) {
    return (
      <Empty className="rounded-2xl border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UploadIcon />
          </EmptyMedia>
          <EmptyTitle>No uploads yet</EmptyTitle>
          <EmptyDescription>Share your first build with the community.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href="/upload">Upload a schematic</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <Card className="rounded-2xl py-0">
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Title</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Format</TableHead>
              <TableHead className="text-right">Downloads</TableHead>
              <TableHead className="hidden text-right md:table-cell">Likes</TableHead>
              <TableHead className="hidden text-right md:table-cell">Size</TableHead>
              <TableHead className="hidden pr-6 text-right lg:table-cell">Uploaded</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="max-w-64 pl-6">
                  <Link href={`/schematics/${s.slug}`} className="line-clamp-1 font-medium hover:underline">
                    {s.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant={s.status === "published" ? "default" : s.status === "removed" ? "destructive" : "secondary"}>
                    {s.status === "published" ? "Public" : s.status === "unlisted" ? "Unlisted" : "Removed"}
                  </Badge>
                </TableCell>
                <TableCell className="hidden font-mono text-xs sm:table-cell">{FORMAT_SHORT[s.format]}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(s.download_count)}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{formatNumber(s.like_count)}</TableCell>
                <TableCell className="hidden text-right text-muted-foreground md:table-cell">{formatBytes(s.file_size)}</TableCell>
                <TableCell className="hidden pr-6 text-right text-muted-foreground lg:table-cell"><TimeAgo iso={s.created_at} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
