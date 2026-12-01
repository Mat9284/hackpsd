import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** 12-column bento grid; tiles choose their own spans. */
export function BentoGrid({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("grid auto-rows-[minmax(9rem,auto)] grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12", className)}
      {...props}
    />
  );
}

/** A Card styled as a bento tile. */
export function BentoCard({ className, ...props }: React.ComponentProps<typeof Card>) {
  return (
    <Card
      className={cn(
        "relative gap-4 overflow-hidden rounded-2xl py-5 transition-colors hover:border-primary/30",
        className,
      )}
      {...props}
    />
  );
}
