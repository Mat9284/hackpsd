"use client";

import dynamic from "next/dynamic";
import { BoxIcon, ImageIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Gallery } from "@/components/gallery";

// three.js is only downloaded when a 3D view is actually shown.
const VoxelViewer = dynamic(() => import("@/components/voxel-viewer").then((m) => m.VoxelViewer), {
  ssr: false,
  loading: () => <Skeleton className="aspect-square rounded-xl sm:aspect-[16/10]" />,
});

export function SchematicMedia({
  modelUrl,
  images,
  title,
  seed,
  size,
}: {
  modelUrl: string | null;
  images: { src: string; pixelated?: boolean }[];
  title: string;
  seed: string;
  size: { x: number; y: number; z: number };
}) {
  const gallery = <Gallery images={images} title={title} seed={seed} size={size} />;
  if (!modelUrl) return gallery;
  return (
    <Tabs defaultValue="3d" className="gap-3">
      <TabsList>
        <TabsTrigger value="3d">
          <BoxIcon /> 3D view
        </TabsTrigger>
        <TabsTrigger value="images" disabled={images.length === 0}>
          <ImageIcon /> Screenshots {images.length > 0 && `(${images.length})`}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="3d">
        <VoxelViewer src={modelUrl} />
      </TabsContent>
      <TabsContent value="images">{gallery}</TabsContent>
    </Tabs>
  );
}
