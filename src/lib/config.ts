// Client-safe configuration. Server-only settings live in env.ts.

/**
 * Public env (inlined into client bundles). Referenced statically so Next.js
 * can replace them at build time.
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  maxUploadMb: Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 100),
  oauthProviders: (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is "github" | "discord" | "google" =>
      ["github", "discord", "google"].includes(s),
    ),
};

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES = 6;

export function maxUploadBytes() {
  const mb = Number.isFinite(publicEnv.maxUploadMb) && publicEnv.maxUploadMb > 0 ? publicEnv.maxUploadMb : 100;
  return Math.floor(mb * 1024 * 1024);
}

export function isSupabaseConfigured() {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabaseKey);
}
