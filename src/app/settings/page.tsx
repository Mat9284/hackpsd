import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/lib/auth";
import { getServerSupabase } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>How other builders see you.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-80" />}>
            <Form />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

async function Form() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/settings");
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("profiles").select("bio").eq("id", viewer.id).single();
  return (
    <ProfileForm
      initial={{
        username: viewer.username,
        displayName: viewer.displayName ?? "",
        bio: data?.bio ?? "",
        avatarUrl: viewer.avatarUrl ?? "",
      }}
    />
  );
}
