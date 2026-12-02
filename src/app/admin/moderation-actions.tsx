"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CheckIcon, ChevronDownIcon, EyeOffIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { moderateReport, type ModerationAction } from "@/app/actions";

export function ModerationActions({ reportId, isComment }: { reportId: string; isComment: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: ModerationAction, label: string) =>
    start(async () => {
      const res = await moderateReport(reportId, action);
      if (res.ok) {
        toast.success(label);
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <ButtonGroup>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => run("dismiss", "Report dismissed")}>
        {pending ? <Spinner /> : <XIcon />} Dismiss
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={pending} aria-label="More actions">
            Act <ChevronDownIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => run("keep", "Marked as reviewed")}>
            <CheckIcon /> Reviewed, no action
          </DropdownMenuItem>
          {isComment ? (
            <DropdownMenuItem variant="destructive" onSelect={() => run("delete_comment", "Comment deleted")}>
              <Trash2Icon /> Delete comment
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem onSelect={() => run("unlist", "Schematic unlisted")}>
                <EyeOffIcon /> Unlist (hide from browse)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => run("remove", "Schematic removed")}>
                <Trash2Icon /> Remove schematic
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}
