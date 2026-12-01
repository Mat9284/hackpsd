"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { HeartIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toggleLike } from "@/app/actions";
import { cn, formatCompact } from "@/lib/utils";

export function LikeButton({
  schematicId,
  slug,
  initialLiked,
  initialCount,
  signedIn,
}: {
  schematicId: string;
  slug: string;
  initialLiked: boolean;
  initialCount: number;
  signedIn: boolean;
}) {
  const [state, setState] = useOptimistic({ liked: initialLiked, count: initialCount });
  const [, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Button variant="outline" asChild>
        <Link href={`/login?next=/schematics/${slug}`}>
          <HeartIcon /> {formatCompact(initialCount)}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      aria-pressed={state.liked}
      onClick={() =>
        startTransition(async () => {
          const like = !state.liked;
          setState({ liked: like, count: Math.max(0, state.count + (like ? 1 : -1)) });
          const res = await toggleLike(schematicId, slug, like);
          if (!res.ok) toast.error(res.error);
        })
      }
    >
      <HeartIcon className={cn(state.liked && "fill-red-500 text-red-500")} />
      {formatCompact(state.count)}
    </Button>
  );
}
