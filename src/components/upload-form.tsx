"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircleIcon, FileUpIcon, ImagePlusIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { parseTags, SchematicFields, type SchematicFieldValues } from "@/components/schematic-fields";
import { MAX_IMAGE_BYTES, MAX_IMAGES, maxUploadBytes } from "@/lib/config";
import { gunzipInBrowser } from "@/lib/schematic/decompress";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { FORMAT_LABELS, formatFromFileName, infoFromRoot, readSchematicRoot, type SchematicInfo } from "@/lib/schematic/parse";
import { buildVoxelModel, type VoxelModel } from "@/lib/schematic/voxels";
import { blockName, cn, formatBytes, formatNumber } from "@/lib/utils";

const MAX_DECOMPRESSED = 256 * 1024 * 1024;
const ACCEPT = ".litematic,.schem,.schematic,.nbt";

const VoxelViewer = dynamic(() => import("@/components/voxel-viewer").then((m) => m.VoxelViewer), {
  ssr: false,
  loading: () => <Skeleton className="aspect-square rounded-xl sm:aspect-[16/10]" />,
});

type Shot = { file: File; url: string };
type Signed = { intentId: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } };

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { data, status: res.status });
  return data as T;
}

/** PUT a file to a signed URL, reporting progress. */
function put(file: Blob, target: Signed["upload"], onProgress: (loaded: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, target.url);
    for (const [k, v] of Object.entries(target.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.send(file);
  });
}

function previewDataUrl(preview: NonNullable<SchematicInfo["preview"]>) {
  const canvas = document.createElement("canvas");
  canvas.width = preview.width;
  canvas.height = preview.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(preview.width, preview.height);
  for (let i = 0; i < preview.argb.length; i++) {
    const v = preview.argb[i];
    img.data[i * 4] = (v >>> 16) & 0xff;
    img.data[i * 4 + 1] = (v >>> 8) & 0xff;
    img.data[i * 4 + 2] = v & 0xff;
    img.data[i * 4 + 3] = (v >>> 24) & 0xff;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

const EMPTY_FIELDS: SchematicFieldValues = {
  title: "",
  description: "",
  categorySlug: null,
  tags: "",
  mcVersion: null,
  status: "published",
};

export function UploadForm({ categories }: { categories: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<SchematicInfo | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [model, setModel] = useState<VoxelModel | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [shots, setShots] = useState<Shot[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const shotsRef = useRef(shots);

  // Keep the latest screenshots for the unmount cleanup below.
  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);
  useEffect(() => () => shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url)), []);

  const pickFile = useCallback(async (f: File) => {
    setParseError(null);
    setInfo(null);
    setPreview(null);
    setModel(null);
    const format = formatFromFileName(f.name);
    if (!format) {
      setParseError("Choose a .litematic, .schem, .schematic or .nbt file.");
      return;
    }
    if (f.size > maxUploadBytes()) {
      setParseError(`That file is ${formatBytes(f.size)}. The limit is ${formatBytes(maxUploadBytes())}.`);
      return;
    }
    setFile(f);
    setParsing(true);
    try {
      await new Promise((r) => setTimeout(r, 0)); // let the spinner paint
      const raw = new Uint8Array(await f.arrayBuffer());
      const { root } = readSchematicRoot(await gunzipInBrowser(raw, MAX_DECOMPRESSED), format);
      const parsed = infoFromRoot(root, format);
      try {
        setModel(buildVoxelModel(root, format));
      } catch {
        setModel(null); // the 3D preview is optional
      }
      setInfo(parsed);
      setPreview(parsed.preview ? previewDataUrl(parsed.preview) : null);
      const baseName = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      setFields((v) => ({
        ...v,
        title: v.title || (parsed.name ?? baseName).slice(0, 100),
        description: v.description || (parsed.description ?? ""),
        mcVersion: parsed.mcVersion && /^\d/.test(parsed.mcVersion) ? parsed.mcVersion : v.mcVersion,
      }));
    } catch (err) {
      setFile(null);
      setParseError(err instanceof Error ? err.message : "Couldn’t read that file");
    } finally {
      setParsing(false);
    }
  }, []);

  function addShots(list: FileList | null) {
    if (!list) return;
    const next: Shot[] = [];
    for (const f of Array.from(list)) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) {
        toast.error(`${f.name}: use PNG, JPEG or WebP`);
        continue;
      }
      if (f.size > MAX_IMAGE_BYTES) {
        toast.error(`${f.name} is larger than ${formatBytes(MAX_IMAGE_BYTES)}`);
        continue;
      }
      next.push({ file: f, url: URL.createObjectURL(f) });
    }
    setShots((s) => {
      const merged = [...s, ...next];
      merged.slice(MAX_IMAGES).forEach((x) => URL.revokeObjectURL(x.url));
      if (merged.length > MAX_IMAGES) toast.info(`Up to ${MAX_IMAGES} screenshots`);
      return merged.slice(0, MAX_IMAGES);
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !info) return;
    setSubmitting(true);
    const totalBytes = file.size + shots.reduce((s, x) => s + x.file.size, 0);
    const done: number[] = [];
    const report = (i: number, loaded: number) => {
      done[i] = loaded;
      setProgress(Math.min(99, Math.round((done.reduce((a, b) => a + (b ?? 0), 0) / totalBytes) * 100)));
    };
    try {
      setProgress(0);
      const all = [file, ...shots.map((s) => s.file)];
      const intents = await Promise.all(
        all.map((f, i) =>
          api<Signed>("/api/uploads", {
            kind: i === 0 ? "schematic" : "image",
            fileName: f.name,
            size: f.size,
            contentType: i === 0 ? undefined : f.type,
          }),
        ),
      );
      await Promise.all(all.map((f, i) => put(f, intents[i].upload, (l) => report(i, l))));
      const res = await api<{ slug: string }>("/api/schematics", {
        intentId: intents[0].intentId,
        imageIntentIds: intents.slice(1).map((x) => x.intentId),
        title: fields.title,
        description: fields.description,
        categorySlug: fields.categorySlug,
        tags: parseTags(fields.tags),
        mcVersion: fields.mcVersion,
        status: fields.status,
      });
      setProgress(100);
      toast.success("Schematic published");
      router.push(`/schematics/${res.slug}`);
    } catch (err) {
      const e = err as Error & { data?: { slug?: string }; status?: number };
      if (e.status === 409 && e.data?.slug) {
        toast.error(e.message, {
          action: { label: "View", onClick: () => router.push(`/schematics/${e.data!.slug}`) },
        });
      } else {
        toast.error(e.message);
      }
      setProgress(null);
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>1. Schematic file</CardTitle>
            <CardDescription>Litematica, WorldEdit/Sponge, MCEdit or structure block files.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) void pickFile(f);
              }}
              className={cn(
                "bg-voxel-grid flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                dragging ? "border-primary bg-primary/5" : "hover:border-primary/50",
              )}
            >
              <input
                type="file"
                accept={ACCEPT}
                className="sr-only"
                disabled={submitting}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void pickFile(f);
                  e.target.value = "";
                }}
              />
              {parsing ? <Spinner className="size-8" /> : <FileUpIcon className="size-8 text-primary" />}
              <div className="flex flex-col gap-1">
                <span className="font-medium">
                  {file ? file.name : "Drop your schematic here, or click to choose"}
                </span>
                <span className="text-sm text-muted-foreground">
                  {file ? formatBytes(file.size) : `${ACCEPT.replaceAll(",", " ")} · up to ${formatBytes(maxUploadBytes())}`}
                </span>
              </div>
              {file && !parsing && (
                <Badge variant="outline" className="gap-1">
                  <RefreshCwIcon className="size-3" /> Choose a different file
                </Badge>
              )}
            </label>
            {parseError && (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertTitle>We couldn’t read that file</AlertTitle>
                <AlertDescription>{parseError}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {model && (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle>3D preview</CardTitle>
              <CardDescription>This is how your build will appear on its page. Drag to rotate, scroll to zoom.</CardDescription>
            </CardHeader>
            <CardContent>
              <VoxelViewer model={model} />
            </CardContent>
          </Card>
        )}

        <Card className={cn("rounded-2xl", !info && "pointer-events-none opacity-50")} aria-disabled={!info}>
          <CardHeader>
            <CardTitle>2. Details</CardTitle>
            <CardDescription>Help builders find your schematic.</CardDescription>
          </CardHeader>
          <CardContent>
            <SchematicFields
              values={fields}
              onChange={(p) => setFields((v) => ({ ...v, ...p }))}
              categories={categories}
              detectedVersion={info?.mcVersion && /^\d/.test(info.mcVersion) ? info.mcVersion : null}
            />
          </CardContent>
        </Card>

        <Card className={cn("rounded-2xl", !info && "pointer-events-none opacity-50")}>
          <CardHeader>
            <CardTitle>3. Screenshots</CardTitle>
            <CardDescription>
              Optional but recommended. The first one becomes the cover. Up to {MAX_IMAGES}, {formatBytes(MAX_IMAGE_BYTES)} each.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Field>
              <FieldLabel className="sr-only">Screenshots</FieldLabel>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shots.map((s, i) => (
                  <div key={s.url} className="group relative aspect-video overflow-hidden rounded-lg border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.url} alt="" className="size-full object-cover" />
                    {i === 0 && <Badge className="absolute bottom-1.5 left-1.5">Cover</Badge>}
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="secondary"
                      className="absolute top-1.5 right-1.5"
                      aria-label="Remove screenshot"
                      onClick={() => {
                        URL.revokeObjectURL(s.url);
                        setShots((all) => all.filter((x) => x !== s));
                      }}
                    >
                      <XIcon />
                    </Button>
                  </div>
                ))}
                {shots.length < MAX_IMAGES && (
                  <label className="flex aspect-video cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground">
                    <ImagePlusIcon className="size-5" />
                    Add images
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        addShots(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
              {preview && shots.length === 0 && (
                <FieldDescription>No screenshots? We’ll use the thumbnail saved inside your Litematica file.</FieldDescription>
              )}
            </Field>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>Detected from file</CardTitle>
            <CardDescription>Checked again on our servers when you publish.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Embedded thumbnail" className="aspect-square w-full rounded-lg border [image-rendering:pixelated]" />
            )}
            {info ? (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Spec label="Format" value={FORMAT_LABELS[info.format]} />
                <Spec label="Version" value={info.mcVersion ?? "Unknown"} />
                <Spec label="Size" value={`${info.size.x}×${info.size.y}×${info.size.z}`} />
                <Spec label="Blocks" value={info.blockCount === null ? "—" : formatNumber(info.blockCount)} />
                <Spec label="Regions" value={String(info.regionCount)} />
                <Spec label="Block types" value={String(info.materials.length)} />
                {info.materials.length > 0 && (
                  <div className="col-span-2 flex flex-col gap-1.5">
                    <dt className="text-muted-foreground">Top materials</dt>
                    {info.materials.slice(0, 5).map((m) => (
                      <dd key={m.id} className="flex justify-between">
                        <span className="truncate">{blockName(m.id)}</span>
                        <span className="font-mono text-muted-foreground">{formatNumber(m.count)}</span>
                      </dd>
                    ))}
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">Choose a file to see its size, version and materials.</p>
            )}
          </CardContent>
        </Card>
        {progress !== null && (
          <div className="flex flex-col gap-2">
            <Progress value={progress} />
            <span className="text-xs text-muted-foreground">{progress < 100 ? `Uploading… ${progress}%` : "Processing…"}</span>
          </div>
        )}
        <Button type="submit" size="lg" disabled={!info || submitting || fields.title.trim().length < 3}>
          {submitting && <Spinner />} Publish schematic
        </Button>
      </div>
    </form>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
