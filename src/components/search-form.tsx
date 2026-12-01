import { SearchIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

/** Plain GET form: works without JavaScript and is fully static. */
export function SearchForm({
  className,
  defaultValue,
  size = "default",
}: {
  className?: string;
  defaultValue?: string;
  size?: "default" | "lg";
}) {
  return (
    <form action="/schematics" role="search" className={cn("w-full", className)}>
      <InputGroup className={cn(size === "lg" && "h-12 rounded-xl bg-background/70 backdrop-blur")}>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          name="q"
          type="search"
          defaultValue={defaultValue}
          placeholder="Search castles, farms, redstone…"
          aria-label="Search schematics"
          maxLength={100}
        />
        {size === "lg" && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="default" size="sm">
              Search
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </form>
  );
}
