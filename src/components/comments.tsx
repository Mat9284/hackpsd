"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FlagIcon, MessageSquareIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ReportDialog } from "@/components/report-dialog";
import { TimeAgo } from "@/components/time-ago";
import { addComment, deleteComment } from "@/app/actions";
import type { CommentData } from "@/lib/data/schematics";

const MAX = 2000;

export function Comments({
  schematicId,
  slug,
  comments,
  viewer,
  canModerate,
}: {
  schematicId: string;
  slug: string;
  comments: CommentData[];
  viewer: { id: string; username: string; avatarUrl: string | null } | null;
  /** Schematic owner or admin: may delete any comment here. */
  canModerate: boolean;
}) {
  const [body, setBody] = useState("");
  const [posting, startPost] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);
  const loginHref = `/login?next=/schematics/${slug}`;

  return (
    <div className="flex flex-col gap-5">
      {viewer ? (
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            startPost(async () => {
              const res = await addComment(schematicId, body);
              if (res.ok) setBody("");
              else toast.error(res.error);
            });
          }}
        >
          <Avatar className="mt-1 size-8">
            {viewer.avatarUrl && <AvatarImage src={viewer.avatarUrl} alt="" />}
            <AvatarFallback className="text-xs">{viewer.username.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <Field className="flex-1 gap-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={MAX}
              rows={2}
              placeholder="Ask a question or share how your paste went…"
              aria-label="Write a comment"
            />
            <div className="flex items-center justify-between gap-3">
              <FieldDescription className="text-xs">
                {body.length > MAX - 200 ? `${MAX - body.length} characters left` : "Be kind. Builders put hours into these."}
              </FieldDescription>
              <Button type="submit" size="sm" disabled={posting || body.trim().length === 0}>
                {posting && <Spinner />} Post
              </Button>
            </div>
          </Field>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Sign in to join the conversation.
          <Button asChild size="sm" variant="outline">
            <Link href={loginHref}>Sign in</Link>
          </Button>
        </div>
      )}

      {comments.length === 0 ? (
        <Empty className="py-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquareIcon />
            </EmptyMedia>
            <EmptyTitle>No comments yet</EmptyTitle>
            <EmptyDescription>Built it in your world? Let the creator know.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y">
          {comments.map((c) => {
            const mine = viewer?.id === c.author?.id;
            return (
              <li key={c.id} className="group flex gap-3 py-4 first:pt-0">
                <Avatar className="size-8">
                  {c.author?.avatarUrl && <AvatarImage src={c.author.avatarUrl} alt="" />}
                  <AvatarFallback className="text-xs">{(c.author?.username ?? "??").slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    {c.author ? (
                      <Link href={`/u/${c.author.username}`} className="font-medium hover:underline">
                        {c.author.displayName ?? c.author.username}
                      </Link>
                    ) : (
                      <span className="font-medium">Deleted user</span>
                    )}
                    <TimeAgo iso={c.createdAt} className="text-xs text-muted-foreground" />
                  </div>
                  <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{c.body}</p>
                </div>
                <div className="flex shrink-0 items-start gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  {(mine || canModerate) && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete comment"
                      disabled={deleting === c.id}
                      onClick={async () => {
                        setDeleting(c.id);
                        const res = await deleteComment(c.id, schematicId);
                        setDeleting(null);
                        if (!res.ok) toast.error(res.error);
                      }}
                    >
                      {deleting === c.id ? <Spinner /> : <Trash2Icon />}
                    </Button>
                  )}
                  {!mine && (
                    <ReportDialog schematicId={schematicId} commentId={c.id} signedIn={Boolean(viewer)} loginHref={loginHref}>
                      <Button variant="ghost" size="icon-sm" aria-label="Report comment">
                        <FlagIcon />
                      </Button>
                    </ReportDialog>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
