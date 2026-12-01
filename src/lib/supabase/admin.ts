import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv, serverEnv } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS: only use after authorising the caller
 * yourself, and never expose results wholesale to the browser.
 */
let client: ReturnType<typeof createClient<Database>> | null = null;

export function getAdminSupabase() {
  if (client) return client;
  const key = serverEnv().serviceKey;
  if (!key) {
    throw new Error("SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is not set");
  }
  client = createClient<Database>(publicEnv.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
