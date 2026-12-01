"use client";

import { useMemo, useState } from "react";
import { SearchIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CopyButton } from "@/components/copy-button";
import type { Material } from "@/lib/schematic/parse";
import { blockName, cn, formatNumber, stacks } from "@/lib/utils";

export function MaterialsTable({ materials, title }: { materials: Material[]; title: string }) {
  const [filter, setFilter] = useState("");
  const total = useMemo(() => materials.reduce((s, m) => s + m.count, 0), [materials]);
  const max = materials[0]?.count ?? 1;
  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase().replace(/\s+/g, "_");
    return f ? materials.filter((m) => m.id.includes(f)) : materials;
  }, [materials, filter]);

  const asText = useMemo(
    () =>
      [`Materials for ${title}`, ...materials.map((m) => `${blockName(m.id)}: ${m.count} (${stacks(m.count)})`)].join(
        "\n",
      ),
    [materials, title],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`Filter ${materials.length} block types`}
            aria-label="Filter materials"
          />
        </InputGroup>
        <CopyButton value={asText} label="Copy list" toastMessage="Materials list copied" className="ml-auto" />
      </div>
      <ScrollArea className={cn("rounded-lg border", rows.length > 8 && "h-96")}>
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead>Block</TableHead>
              <TableHead className="text-right">Count</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Stacks</TableHead>
              <TableHead className="hidden w-40 md:table-cell">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-medium">{blockName(m.id)}</span>
                    <span className="font-mono text-xs text-muted-foreground">{m.id}</span>
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatNumber(m.count)}</TableCell>
                <TableCell className="hidden text-right font-mono text-xs text-muted-foreground sm:table-cell">
                  {stacks(m.count)}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div className="flex items-center gap-2">
                    <Progress value={(m.count / max) * 100} className="h-1.5" />
                    <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                      {((m.count / total) * 100).toFixed(m.count / total < 0.1 ? 1 : 0)}%
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
      <p className="text-xs text-muted-foreground">
        SB = shulker box (1,728 items), st = stack of 64. Air and void blocks are not counted.
      </p>
    </div>
  );
}
