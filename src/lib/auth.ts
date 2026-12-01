import "server-only";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerSupabase } from "@/lib/supabase/server";

export interface Viewer {
  id: string;
  email: string | null;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
}

/**
 * The signed-in user, verified via getClaims(), or null.
 * Reads cookies: call from inside <Suspense>, a route handler or an action.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name, avatar_url, is_admin")
    .eq("id", sub)
    .maybeSingle();
  if (!profile) return null;
  return {
    id: sub,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
    username: profile.username,
    displayName: profile.display_name,
    avatarUrl: profile.avatar_url,
    isAdmin: profile.is_admin,
  };
});

/** Verified user id for route handlers and actions. */
export async function requireUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}
