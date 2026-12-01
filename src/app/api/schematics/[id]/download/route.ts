import { getBucket } from "@/lib/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Count the download and redirect to a short-lived signed URL. */
export async function GET(_request: Request, ctx: RouteContext<"/api/schematics/[id]/download">) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("schematics")
    .select("id, file_key, file_name, storage_provider, status")
    .eq("id", id)
    .maybeSingle();
  if (error) return new Response("Download unavailable", { status: 503 });
  if (!data || data.status === "removed") return new Response("Not found", { status: 404 });

  const url = await getBucket("files", data.storage_provider).createDownloadUrl(data.file_key, {
    fileName: data.file_name,
    expiresIn: 5 * 60,
  });
  // Counting must not block the download if it fails.
  await admin.rpc("increment_downloads", { schematic: data.id }).then(
    ({ error: rpcError }) => rpcError && console.error("download count failed", rpcError.message),
  );

  return new Response(null, {
    status: 302,
    headers: { location: url, "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
