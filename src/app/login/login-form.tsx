"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { MailCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { publicEnv } from "@/lib/config";
import { getBrowserSupabase } from "@/lib/supabase/browser";

const PROVIDER_LABELS = { github: "GitHub", discord: "Discord", google: "Google" } as const;

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  // Built on demand: `window` doesn't exist during server rendering.
  const callback = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const { error } = await getBrowserSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback() },
    });
    setSending(false);
    if (error) toast.error(error.message);
    else setSent(true);
  }

  async function oauth(provider: keyof typeof PROVIDER_LABELS) {
    const { error } = await getBrowserSupabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: callback() },
    });
    if (error) toast.error(error.message);
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <MailCheckIcon className="size-10 text-primary" />
        <p className="font-medium">Check your inbox</p>
        <p className="text-sm text-muted-foreground">
          We sent a sign-in link to <span className="font-medium text-foreground">{email}</span>.
        </p>
        <Button variant="ghost" size="sm" onClick={() => setSent(false)}>
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <FieldGroup>
      {publicEnv.oauthProviders.length > 0 && (
        <>
          <div className="flex flex-col gap-2">
            {publicEnv.oauthProviders.map((p) => (
              <Button key={p} variant="outline" type="button" onClick={() => oauth(p)}>
                Continue with {PROVIDER_LABELS[p]}
              </Button>
            ))}
          </div>
          <FieldSeparator>or</FieldSeparator>
        </>
      )}
      <form onSubmit={sendLink} className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="steve@example.com"
          />
          <FieldDescription>We’ll email you a magic link. No password needed.</FieldDescription>
        </Field>
        <Button type="submit" disabled={sending}>
          {sending && <Spinner />} Send sign-in link
        </Button>
      </form>
    </FieldGroup>
  );
}
