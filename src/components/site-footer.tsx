import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import { LogoMark, SITE_NAME } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-sm flex-col gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <LogoMark className="size-6" /> {SITE_NAME}
          </div>
          <p className="text-sm text-muted-foreground">
            A community library of Minecraft schematics. Litematica, WorldEdit and structure files with a full
            materials list for every build.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 text-sm">
          <div className="flex flex-col gap-2">
            <span className="font-medium">Explore</span>
            <Link className="text-muted-foreground hover:text-foreground" href="/schematics">Browse</Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/categories">Categories</Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/schematics?sort=popular">Popular</Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="font-medium">Create</span>
            <Link className="text-muted-foreground hover:text-foreground" href="/upload">Upload</Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/dashboard">My schematics</Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/settings">Settings</Link>
          </div>
        </div>
      </div>
      <Separator />
      <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted-foreground">
        Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
      </p>
    </footer>
  );
}
