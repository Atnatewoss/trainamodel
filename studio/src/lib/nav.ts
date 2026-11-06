import {
  Database,
  ChatCircleDots,
  Gear,
  House,
  Package,
  Train,
} from "@phosphor-icons/react";

export const navItems = [
  { href: "/", label: "Overview", icon: House },
  { href: "/datasets", label: "Datasets", icon: Database },
  { href: "/training", label: "Training", icon: Train },
  { href: "/models", label: "Models", icon: Package },
  { href: "/assistant", label: "Assistant", icon: ChatCircleDots },
];

export const secondaryNav = [
  { href: "/settings", label: "Settings", icon: Gear },
];
