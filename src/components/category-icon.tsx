import {
  Building2Icon,
  CastleIcon,
  CpuIcon,
  HouseIcon,
  MountainIcon,
  PaletteIcon,
  ShapesIcon,
  ShipIcon,
  SofaIcon,
  WheatIcon,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  house: HouseIcon,
  castle: CastleIcon,
  cpu: CpuIcon,
  wheat: WheatIcon,
  "building-2": Building2Icon,
  ship: ShipIcon,
  palette: PaletteIcon,
  mountain: MountainIcon,
  sofa: SofaIcon,
  shapes: ShapesIcon,
};

export function CategoryIcon({ icon, className }: { icon: string | null; className?: string }) {
  const Icon = (icon && ICONS[icon]) || ShapesIcon;
  return <Icon className={className} aria-hidden />;
}
