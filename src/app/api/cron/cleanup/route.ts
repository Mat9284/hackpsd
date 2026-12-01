import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { getBucket } from "@/lib/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Deletes files from uploads that were never published (the browser uploaded
 * but never finalized, or validation failed). Call daily from a cron job:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://your.site/api/cron/cleanup
 * Vercel Cron sends this header automatically when CRON_SECRET is set.
 */
export async function GET(request: Request) {
  const secret = serverEnv().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const admin = getAdminSupabase();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from("upload_intents")
    .select("id, kind, storage_provider, object_key")
    .is("consumed_at", null)
    .lt("created_at", cutoff)
    .limit(1000);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let removed = 0;
  const done: string[] = [];
  const groups = new Map<string, typeof data>();
  for (const row of data) {
    const key = `${row.storage_provider}:${row.kind}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const rows of groups.values()) {
    const { storage_provider, kind } = rows[0];
    try {
      await getBucket(kind === "schematic" ? "files" : "media", storage_provider).remove(rows.map((r) => r.object_key));
      removed += rows.length;
      done.push(...rows.map((r) => r.id));
    } catch (err) {
      console.error("cleanup failed", storage_provider, kind, err);
    }
  }
  if (done.length) await admin.from("upload_intents").delete().in("id", done);
  return Response.json({ removed }, { headers: { "cache-control": "no-store" } });
}
