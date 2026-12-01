"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyButton({
  value,
  label = "Copy",
  toastMessage = "Copied to clipboard",
  ...props
}: { value: string; label?: string; toastMessage?: string } & Omit<React.ComponentProps<typeof Button>, "value">) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      {...props}
      onClick={async () => {
        try {
          // Relative paths are copied as full URLs.
          await navigator.clipboard.writeText(value.startsWith("/") ? `${window.location.origin}${value}` : value);
          setCopied(true);
          toast.success(toastMessage);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy");
        }
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      {label}
    </Button>
  );
}
