import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarIcon, DownloadIcon, FileBoxIcon, HeartIcon, PackageOpenIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { BentoCard, BentoGrid } from "@/components/bento";
import { SchematicGrid } from "@/components/schematic-card";
import { SchematicGridSkeleton } from "@/components/schematic-grid-skeleton";
import { getProfileByUsername } from "@/lib/data/schematics";
import { formatCompact } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  const data = await getProfileByUsername(username);
  if (!data) return { title: "Builder not found" };
  const name = data.profile.display_name ?? data.profile.username;
  return { title: `${name} (@${data.profile.username})`, description: data.profile.bio ?? `Schematics by ${name}` };
}

export default function ProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-40 rounded-2xl" />
            <SchematicGridSkeleton count={8} />
          </>
        }
      >
        <Profile params={params} />
      </Suspense>
    </div>
  );
}

async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const data = await getProfileByUsername(username);
  if (!data) notFound();
  const { profile, items, totals } = data;
  const name = profile.display_name ?? profile.username;

  return (
    <>
      <BentoGrid className="auto-rows-auto">
        <BentoCard className="bg-voxel-grid md:col-span-6 lg:col-span-6">
          <CardHeader className="flex flex-row items-center gap-4">
            <Avatar className="size-20 border-2 border-primary/40">
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt="" />}
              <AvatarFallback className="text-2xl">{profile.username.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-1">
              <CardTitle className="truncate text-2xl">{name}</CardTitle>
              <CardDescription>@{profile.username}</CardDescription>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarIcon className="size-3.5" /> Joined{" "}
                {new Date(profile.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
              </span>
            </div>
          </CardHeader>
          {profile.bio && (
            <CardContent>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{profile.bio}</p>
            </CardContent>
          )}
        </BentoCard>
        <Stat label="Schematics" value={totals.uploads} icon={<FileBoxIcon />} />
        <Stat label="Downloads" value={totals.downloads} icon={<DownloadIcon />} />
        <Stat label="Likes" value={totals.likes} icon={<HeartIcon />} />
      </BentoGrid>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold tracking-tight">Schematics by {name}</h2>
        {items.length ? (
          <SchematicGrid items={items} />
        ) : (
          <Empty className="rounded-2xl border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageOpenIcon />
              </EmptyMedia>
              <EmptyTitle>No public schematics yet</EmptyTitle>
              <EmptyDescription>Check back later.</EmptyDescription>
            </EmptyHeader>
            <Button asChild variant="outline">
              <Link href="/schematics">Browse others</Link>
            </Button>
          </Empty>
        )}
      </section>
    </>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <BentoCard className="justify-between md:col-span-2 lg:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardDescription>{label}</CardDescription>
        <span className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-4">{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold tabular-nums">{formatCompact(value)}</div>
      </CardContent>
    </BentoCard>
  );
}
