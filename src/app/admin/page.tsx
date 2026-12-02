import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FlagIcon, MessageSquareIcon, ShieldCheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TimeAgo } from "@/components/time-ago";
import { getViewer } from "@/lib/auth";
import type { ReportReasonEnum, SchematicStatusEnum } from "@/lib/database.types";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { ModerationActions } from "./moderation-actions";

export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

const REASON_LABELS: Record<ReportReasonEnum, string> = {
  broken: "Broken",
  stolen: "Not their work",
  inappropriate: "Inappropriate",
  spam: "Spam",
  other: "Other",
};

export default function AdminPage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
          <ShieldCheckIcon className="size-7 text-primary" /> Moderation
        </h1>
        <p className="text-muted-foreground">Open reports, most-reported first. Removing a schematic hides it everywhere but keeps the file.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Reports />
      </Suspense>
    </div>
  );
}

interface ReportRow {
  id: string;
  reason: ReportReasonEnum;
  details: string;
  created_at: string;
  comment_id: string | null;
  schematic_id: string;
  schematic: { slug: string; title: string; status: SchematicStatusEnum; owner: { username: string } | null } | null;
  comment: { body: string } | null;
  reporter: { username: string } | null;
}

async function Reports() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) notFound();

  const { data, error } = await getAdminSupabase()
    .from("reports")
    .select(
      "id, reason, details, created_at, comment_id, schematic_id, schematic:schematics!reports_schematic_id_fkey(slug, title, status, owner:profiles!schematics_owner_id_fkey(username)), comment:comments!reports_comment_id_fkey(body), reporter:profiles!reports_reporter_id_fkey(username)",
    )
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  const rows = data as unknown as ReportRow[];

  // How many open reports each item has, so repeat offenders float to the top.
  const key = (r: ReportRow) => `${r.schematic_id}:${r.comment_id ?? ""}`;
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  const sorted = [...rows].sort((a, b) => (counts.get(key(b)) ?? 0) - (counts.get(key(a)) ?? 0));

  if (sorted.length === 0) {
    return (
      <Empty className="rounded-2xl border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldCheckIcon />
          </EmptyMedia>
          <EmptyTitle>All clear</EmptyTitle>
          <EmptyDescription>No open reports right now.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Card className="rounded-2xl py-0">
      <CardHeader className="pt-6">
        <CardTitle>{sorted.length} open report{sorted.length === 1 ? "" : "s"}</CardTitle>
        <CardDescription>Acting on a report closes every open report about the same item.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Reported</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead className="hidden md:table-cell">Details</TableHead>
              <TableHead className="hidden sm:table-cell">By</TableHead>
              <TableHead className="pr-6 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((r) => {
              const n = counts.get(key(r)) ?? 1;
              return (
                <TableRow key={r.id} className="align-top">
                  <TableCell className="max-w-72 pl-6">
                    <div className="flex flex-col gap-1 whitespace-normal">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {r.comment_id ? <MessageSquareIcon className="size-3.5" /> : <FlagIcon className="size-3.5" />}
                        {r.comment_id ? "Comment on" : "Schematic"}
                        {n > 1 && <Badge variant="destructive">{n} reports</Badge>}
                        {r.schematic?.status && r.schematic.status !== "published" && <Badge variant="outline">{r.schematic.status}</Badge>}
                      </span>
                      {r.schematic ? (
                        <Link href={`/schematics/${r.schematic.slug}${r.comment_id ? "#comments" : ""}`} className="font-medium hover:underline">
                          {r.schematic.title}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Deleted</span>
                      )}
                      {r.comment && <q className="line-clamp-2 text-sm text-muted-foreground">{r.comment.body}</q>}
                      {r.schematic?.owner && <span className="text-xs text-muted-foreground">by @{r.schematic.owner.username}</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{REASON_LABELS[r.reason]}</Badge>
                  </TableCell>
                  <TableCell className="hidden max-w-80 whitespace-normal text-sm text-muted-foreground md:table-cell">
                    {r.details || "—"}
                  </TableCell>
                  <TableCell className="hidden text-sm sm:table-cell">
                    <div className="flex flex-col">
                      <span>@{r.reporter?.username ?? "unknown"}</span>
                      <TimeAgo iso={r.created_at} className="text-xs text-muted-foreground" />
                    </div>
                  </TableCell>
                  <TableCell className="pr-6 text-right">
                    <ModerationActions reportId={r.id} isComment={Boolean(r.comment_id)} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
