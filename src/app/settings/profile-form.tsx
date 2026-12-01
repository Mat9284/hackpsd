"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { updateProfile } from "@/app/actions";

export function ProfileForm({
  initial,
}: {
  initial: { username: string; displayName: string; bio: string; avatarUrl: string };
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateProfile(v);
          if (res.ok) {
            toast.success("Profile saved");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="username">Username</FieldLabel>
          <Input id="username" value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} maxLength={24} required />
          <FieldDescription>Your profile lives at /u/{v.username || "username"}.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="displayName">Display name</FieldLabel>
          <Input id="displayName" value={v.displayName} onChange={(e) => setV({ ...v, displayName: e.target.value })} maxLength={48} />
        </Field>
        <Field>
          <FieldLabel htmlFor="avatarUrl">Avatar URL</FieldLabel>
          <Input id="avatarUrl" type="url" value={v.avatarUrl} onChange={(e) => setV({ ...v, avatarUrl: e.target.value })} placeholder="https://…" />
        </Field>
        <Field>
          <FieldLabel htmlFor="bio">Bio</FieldLabel>
          <Textarea id="bio" value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} maxLength={500} rows={4} />
        </Field>
        <Button type="submit" disabled={pending} className="w-fit">
          {pending && <Spinner />} Save profile
        </Button>
      </FieldGroup>
    </form>
  );
}
