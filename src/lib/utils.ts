import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

export function formatCompact(n: number | null | undefined) {
  return compact.format(n ?? 0);
}

export function formatNumber(n: number | null | undefined) {
  return full.format(n ?? 0);
}

export function formatBytes(bytes: number | null | undefined) {
  const b = bytes ?? 0;
  if (b < 1024) return `${b} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function slugify(input: string) {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** "minecraft:oak_planks" -> "Oak Planks" */
export function blockName(id: string) {
  const name = id.includes(":") ? id.slice(id.indexOf(":") + 1) : id;
  return name
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Stacks of 64 / shulker boxes, the way builders think about materials. */
export function stacks(count: number) {
  const shulkers = Math.floor(count / (64 * 27));
  const rest = count - shulkers * 64 * 27;
  const s = Math.floor(rest / 64);
  const items = rest % 64;
  const parts: string[] = [];
  if (shulkers) parts.push(`${shulkers} SB`);
  if (s) parts.push(`${s} st`);
  if (items || parts.length === 0) parts.push(`${items}`);
  return parts.join(" + ");
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.345, "week"],
    [12, "month"],
    [Infinity, "year"],
  ];
  let v = -diff;
  for (const [size, unit] of steps) {
    if (Math.abs(v) < size) return rtf.format(Math.round(v), unit);
    v /= size;
  }
  return "";
}
