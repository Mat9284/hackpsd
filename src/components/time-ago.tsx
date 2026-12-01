"use client";

import { useEffect, useState } from "react";
import { timeAgo } from "@/lib/utils";

/**
 * Relative time ("3 days ago"). Renders a stable date on the server so the
 * page can be prerendered, then switches to relative time in the browser.
 */
export function TimeAgo({ iso, className }: { iso: string; className?: string }) {
  const absolute = new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  const [label, setLabel] = useState(absolute);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional client-only switch
    setLabel(timeAgo(iso));
  }, [iso]);
  return (
    <time dateTime={iso} title={absolute} className={className}>
      {label}
    </time>
  );
}
