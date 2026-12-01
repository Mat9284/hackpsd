import "server-only";
import { z } from "zod";

export * from "./config";

const serverSchema = z
  .object({
    SUPABASE_SECRET_KEY: z.string().min(1).optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    STORAGE_PROVIDER: z.enum(["supabase", "s3", "azure"]).default("supabase"),

    S3_REGION: z.string().default("us-east-1"),
    S3_ENDPOINT: z.string().url().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),
    S3_FILES_BUCKET: z.string().optional(),
    S3_MEDIA_BUCKET: z.string().optional(),
    S3_MEDIA_PUBLIC_URL: z.string().url().optional(),

    AZURE_STORAGE_ACCOUNT: z.string().optional(),
    AZURE_STORAGE_KEY: z.string().optional(),
    AZURE_STORAGE_ENDPOINT: z.string().url().optional(),
    AZURE_FILES_CONTAINER: z.string().default("schematics"),
    AZURE_MEDIA_CONTAINER: z.string().default("media"),
    AZURE_MEDIA_PUBLIC_URL: z.string().url().optional(),

    UPLOADS_PER_HOUR: z.coerce.number().int().positive().default(60),
    CRON_SECRET: z.string().min(16).optional(),
  })
  .transform((e) => ({
    ...e,
    serviceKey: e.SUPABASE_SECRET_KEY ?? e.SUPABASE_SERVICE_ROLE_KEY,
  }));

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

/** Validated server-only env. Throws a readable error on misconfiguration. */
export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}
