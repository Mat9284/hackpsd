# Blockprint

A community library of Minecraft schematics. People upload Litematica, WorldEdit/Sponge, MCEdit and structure-block files. Every upload is read block by block, so each build page shows its dimensions, Minecraft version and a full **materials list**, the way a PC build site lists parts.

- **Next.js 16** (App Router, Cache Components, Turbopack) + **shadcn/ui** (Radix) + Tailwind 4
- **Supabase**: Postgres (full-text search, row-level security), Auth (magic link + OAuth), Storage
- **Pluggable file storage**: Supabase Storage by default, or **AWS S3 / any S3-compatible store** (R2, B2, MinIO…) or **Azure Blob** via one env var

## Features

| | |
| --- | --- |
| Formats | `.litematic`, `.schem` (Sponge v1–3), `.schematic` (MCEdit), `.nbt` (structure blocks) |
| Auto-extracted | size, volume, block count, regions, data version → MC version, author, Litematica thumbnail |
| Materials list | exact per-block counts, stacks / shulker boxes, filter, copy as text |
| 3D viewer | orbit / zoom, auto-rotate, fullscreen, layer-by-layer slider; live preview while uploading |
| Browse | full-text search, category / format / version / "uses block" filters, sort by new, downloads, likes, size |
| Accounts | magic-link email, GitHub / Discord / Google; profiles, likes, dashboard, edit and delete |
| Community | comments (rate-limited, deletable by author, uploader or admin), report button on schematics and comments |
| Moderation | `/admin` queue for admins: dismiss, unlist, remove schematic, delete comment |
| SEO | `robots.txt`, `sitemap.xml` + paged schematic sitemaps, generated share images for every schematic |
| Uploads | direct-to-storage signed URLs with progress bar, up to 6 screenshots, duplicate detection (SHA-256) |

## How uploads work

```
browser ── parse file locally (instant preview + prefilled form)
   │
   ├─ POST /api/uploads        → signed PUT URL + upload intent (rate-limited)
   ├─ PUT  <storage>           → file goes straight to Supabase / S3 / Azure
   └─ POST /api/schematics     → server re-downloads, checks size + SHA-256,
                                 gunzips with a size cap, parses NBT, renders
                                 the thumbnail + 3D model and publishes the row
```

The server never trusts metadata from the browser. Inserts happen only with the service role, after validation. Users can edit descriptive columns only (enforced by RLS plus column grants). Downloads go through `/api/schematics/:id/download`, which counts the download and redirects to a 5-minute signed URL.

## Getting started

**No terminal?** Follow [docs/DEPLOY.md](docs/DEPLOY.md): everything happens in the Supabase and Vercel websites, and the database is one copy-paste of [`supabase/setup.sql`](supabase/setup.sql).

With a terminal:

```bash
npm install
cp .env.example .env.local

# Local Supabase (needs Docker)
npx supabase start          # prints the URL and keys → put them in .env.local
npx supabase db reset       # applies supabase/migrations

npm run dev                 # http://localhost:3000
```

Local auth emails (magic links) are caught by Mailpit at http://127.0.0.1:54324.

### Hosted Supabase

1. Create a project and run `npx supabase link` then `npx supabase db push`.
2. Copy the project URL, publishable key and secret key into your env.
3. Auth → URL configuration: add `https://your-domain/auth/callback` to the redirect URLs.
4. Optional: enable the GitHub / Discord / Google providers and list them in `NEXT_PUBLIC_AUTH_PROVIDERS`.

## Switching storage to S3 or Azure

Set `STORAGE_PROVIDER=s3` (or `azure`) plus the matching variables in `.env.example`. Each schematic row records which provider holds its files, so existing uploads keep working after you switch.

Buckets need **CORS** so browsers can upload directly. Allow `PUT` from your site origin with the `content-type` header (Azure also needs `x-ms-blob-type`). The media bucket (screenshots, thumbnails) must be publicly readable, ideally behind a CDN set as `S3_MEDIA_PUBLIC_URL` / `AZURE_MEDIA_PUBLIC_URL`. The schematics bucket stays private.

Example S3 CORS:

```json
[{ "AllowedOrigins": ["https://your-domain"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```

## Housekeeping

`/api/cron/cleanup` deletes files from uploads that were never published (older than 24 h). It needs `Authorization: Bearer $CRON_SECRET`. `vercel.json` schedules it daily on Vercel; elsewhere, call it from any cron.

## Project layout

```
src/app/                    routes (home bento, /schematics, /schematics/[slug], /upload, /u/[username], …)
src/app/api/                uploads, publish, download, cron
src/components/ui/          shadcn/ui components
src/lib/schematic/          NBT reader, format parsers, 3D voxel models, block colours (+ tests)
src/lib/storage/            Supabase / S3 / Azure behind one interface
src/lib/data/               cached public queries ("use cache" + tags)
supabase/migrations/        schema, RLS, triggers, buckets, categories
```

## Scripts

| | |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | parser test suite (Vitest) |
| `npm run typecheck` / `lint` | TypeScript, ESLint |
| `npm run db:start` / `db:reset` | local Supabase |
| `npm run db:types` | regenerate DB types from the local database |
| `npm run db:setup-sql` | rebuild `supabase/setup.sql` after adding a migration |

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
