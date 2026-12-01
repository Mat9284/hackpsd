import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

/**
 * Anonymous, cookie-free client for public reads. Safe to use inside
 * `"use cache"` functions because its results don't depend on the viewer.
 */
let client: ReturnType<typeof createClient<Database>> | null = null;

export function getPublicSupabase() {
  client ??= createClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
