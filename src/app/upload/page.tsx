import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { UploadForm } from "@/components/upload-form";
import { getCategories } from "@/lib/data/schematics";

export const metadata: Metadata = { title: "Upload a schematic", robots: { index: false } };

export default function UploadPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Upload a schematic</h1>
        <p className="text-muted-foreground">
          We read your file to fill in the size, version and materials list automatically.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  const categories = await getCategories().catch(() => []);
  return <UploadForm categories={categories.map(({ slug, name }) => ({ slug, name }))} />;
}
