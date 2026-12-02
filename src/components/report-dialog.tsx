"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { reportContent } from "@/app/actions";

const REASONS = [
  { value: "broken", label: "Broken or doesn't paste", hint: "Corrupt file, wrong version, missing blocks" },
  { value: "stolen", label: "Not the uploader's work", hint: "Re-uploaded without the creator's permission" },
  { value: "inappropriate", label: "Inappropriate content", hint: "Offensive builds, text or images" },
  { value: "spam", label: "Spam or misleading", hint: "Ads, fake screenshots, junk files" },
  { value: "other", label: "Something else", hint: "Tell us below" },
] as const;

type Reason = (typeof REASONS)[number]["value"];

export function ReportDialog({
  schematicId,
  commentId,
  signedIn,
  loginHref,
  children,
}: {
  schematicId: string;
  commentId?: string;
  signedIn: boolean;
  loginHref: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>("broken");
  const [details, setDetails] = useState("");
  const [pending, start] = useTransition();
  const what = commentId ? "comment" : "schematic";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report this {what}</DialogTitle>
          <DialogDescription>Moderators review every report. The uploader isn’t told who reported.</DialogDescription>
        </DialogHeader>
        {signedIn ? (
          <form
            id="report-form"
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await reportContent({ schematicId, commentId, reason, details });
                if (res.ok) {
                  toast.success(res.message ?? "Report sent");
                  setOpen(false);
                  setDetails("");
                } else toast.error(res.error);
              });
            }}
          >
            <FieldSet>
              <RadioGroup value={reason} onValueChange={(v) => setReason(v as Reason)} className="gap-3">
                {REASONS.filter((r) => !commentId || r.value !== "broken").map((r) => (
                  <Field key={r.value} orientation="horizontal">
                    <RadioGroupItem value={r.value} id={`reason-${r.value}`} />
                    <FieldContent>
                      <FieldLabel htmlFor={`reason-${r.value}`} className="font-medium">
                        {r.label}
                      </FieldLabel>
                      <FieldDescription>{r.hint}</FieldDescription>
                    </FieldContent>
                  </Field>
                ))}
              </RadioGroup>
            </FieldSet>
            <Field>
              <FieldLabel htmlFor="report-details">Details (optional)</FieldLabel>
              <Textarea
                id="report-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={reason === "stolen" ? "Link to the original creator, if you know it" : "What did you notice?"}
              />
            </Field>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">You need to be signed in to send a report.</p>
        )}
        <DialogFooter>
          {signedIn ? (
            <Button type="submit" form="report-form" disabled={pending}>
              {pending && <Spinner />} Send report
            </Button>
          ) : (
            <Button asChild>
              <Link href={loginHref}>Sign in</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
