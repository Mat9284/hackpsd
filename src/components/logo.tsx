import Link from "next/link";
import { cn } from "@/lib/utils";

export const SITE_NAME = "Blockprint";

/** Isometric voxel mark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <path d="M16 3 28 10 16 17 4 10Z" className="fill-primary" />
      <path d="M4 10 16 17V30L4 23Z" className="fill-primary/70" />
      <path d="M28 10 16 17V30L28 23Z" className="fill-primary/45" />
      <path d="M16 3 28 10 16 17 4 10Z" className="fill-none stroke-background/40" strokeWidth="0.75" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className="text-lg">{SITE_NAME}</span>
    </Link>
  );
}
