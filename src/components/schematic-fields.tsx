"use client";

import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MC_VERSION_OPTIONS } from "@/lib/schematic/versions";

export interface SchematicFieldValues {
  title: string;
  description: string;
  categorySlug: string | null;
  tags: string;
  mcVersion: string | null;
  status: "published" | "unlisted";
}

const NONE = "__none";

export function parseTags(raw: string) {
  return [
    ...new Set(
      raw
        .split(/[,#\n]/)
        .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 24))
        .filter(Boolean),
    ),
  ].slice(0, 10);
}

export function SchematicFields({
  values,
  onChange,
  categories,
  detectedVersion,
}: {
  values: SchematicFieldValues;
  onChange: (patch: Partial<SchematicFieldValues>) => void;
  categories: { slug: string; name: string }[];
  detectedVersion?: string | null;
}) {
  const versionOptions = [...new Set([values.mcVersion, detectedVersion, ...MC_VERSION_OPTIONS].filter(Boolean))] as string[];
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="title">Title</FieldLabel>
        <Input
          id="title"
          value={values.title}
          onChange={(e) => onChange({ title: e.target.value })}
          maxLength={100}
          required
          placeholder="Cozy spruce cottage"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="description">Description</FieldLabel>
        <Textarea
          id="description"
          value={values.description}
          onChange={(e) => onChange({ description: e.target.value })}
          maxLength={10000}
          rows={5}
          placeholder="What is it, how do you use it, any mods or settings needed?"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="category">Category</FieldLabel>
          <Select value={values.categorySlug ?? NONE} onValueChange={(v) => onChange({ categorySlug: v === NONE ? null : v })}>
            <SelectTrigger id="category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Uncategorised</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.slug} value={c.slug}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="version">Minecraft version</FieldLabel>
          <Select value={values.mcVersion ?? NONE} onValueChange={(v) => onChange({ mcVersion: v === NONE ? null : v })}>
            <SelectTrigger id="version" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Unknown</SelectItem>
              {versionOptions.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                  {v === detectedVersion ? " (detected)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor="tags">Tags</FieldLabel>
        <Input
          id="tags"
          value={values.tags}
          onChange={(e) => onChange({ tags: e.target.value })}
          placeholder="medieval, survival, spruce"
        />
        <FieldDescription>Up to 10, separated by commas.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>Visibility</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          value={values.status}
          onValueChange={(v) => v && onChange({ status: v as SchematicFieldValues["status"] })}
          className="w-fit"
        >
          <ToggleGroupItem value="published" className="px-4">Public</ToggleGroupItem>
          <ToggleGroupItem value="unlisted" className="px-4">Unlisted</ToggleGroupItem>
        </ToggleGroup>
        <FieldDescription>Unlisted schematics only appear to people with the link.</FieldDescription>
      </Field>
    </FieldGroup>
  );
}
