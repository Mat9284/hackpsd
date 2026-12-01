"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { FilterXIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { FORMAT_LABELS, SCHEMATIC_FORMATS } from "@/lib/schematic/parse";
import { MC_VERSION_OPTIONS } from "@/lib/schematic/versions";
import { SORTS } from "@/lib/data/types";

const ANY = "__any";

export function BrowseFilters({ categories }: { categories: { slug: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v && v !== ANY) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  const select = (name: string, label: string, options: { value: string; label: string }[], anyLabel = "Any") => (
    <Field>
      <FieldLabel htmlFor={`f-${name}`}>{label}</FieldLabel>
      <Select value={params.get(name) ?? ANY} onValueChange={(v) => update({ [name]: v })}>
        <SelectTrigger id={`f-${name}`} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );

  const hasFilters = ["q", "category", "format", "version", "tag", "block"].some((k) => params.get(k));

  return (
    <FieldGroup className="gap-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          update({ q: String(data.get("q") ?? "").trim() || null });
        }}
      >
        <Field>
          <FieldLabel htmlFor="f-q">Search</FieldLabel>
          <InputGroup>
            <InputGroupAddon>{pending ? <Spinner /> : <SearchIcon />}</InputGroupAddon>
            <InputGroupInput id="f-q" name="q" type="search" defaultValue={params.get("q") ?? ""} placeholder="Name, tag, author…" />
          </InputGroup>
        </Field>
      </form>
      {select("sort", "Sort by", Object.entries(SORTS).filter(([k]) => k !== "new").map(([value, label]) => ({ value, label })), "Newest")}
      {select("category", "Category", categories.map((c) => ({ value: c.slug, label: c.name })))}
      {select("format", "Format", SCHEMATIC_FORMATS.map((f) => ({ value: f, label: `${FORMAT_LABELS[f]} (.${f})` })))}
      {select("version", "Minecraft version", MC_VERSION_OPTIONS.map((v) => ({ value: v, label: v })))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          update({ block: String(data.get("block") ?? "").trim().toLowerCase().replace(/\s+/g, "_") || null });
        }}
      >
        <Field>
          <FieldLabel htmlFor="f-block">Uses block</FieldLabel>
          <InputGroup>
            <InputGroupInput id="f-block" name="block" defaultValue={params.get("block") ?? ""} placeholder="e.g. cherry_planks" />
          </InputGroup>
        </Field>
      </form>
      {hasFilters && (
        <Button variant="outline" onClick={() => startTransition(() => router.push(pathname))}>
          <FilterXIcon /> Clear filters
        </Button>
      )}
    </FieldGroup>
  );
}
