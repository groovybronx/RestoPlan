import { Moon, Sun } from "lucide-react";
import type { ServiceType } from "../types";

export interface ServiceIconProps {
  service: ServiceType;
  size?: "xs" | "sm" | "md";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ServiceIconProps["size"]>, string> = {
  xs: "w-2.5 h-2.5",
  sm: "w-3 h-3",
  md: "w-3.5 h-3.5",
};

export function ServiceIcon({
  service,
  size = "xs",
  className = "",
}: ServiceIconProps) {
  const Icon = service === "MIDI" ? Sun : Moon;
  const tone = service === "MIDI" ? "text-service-midi" : "text-service-soir";
  return (
    <Icon
      className={`${SIZE_CLASSES[size]} ${tone} shrink-0 ${className}`.trim()}
      aria-hidden="true"
    />
  );
}
