"use client";

import { useTranslations } from "next-intl";
import { DEFAULT_PADDLE_COLOR } from "@/lib/constants";

export const PADDLE_COLORS = [
  { name: "White", hex: DEFAULT_PADDLE_COLOR },
  { name: "Cyan", hex: "#22d3ee" },
  { name: "Magenta", hex: "#e879f9" },
  { name: "Lime", hex: "#84cc16" },
  { name: "Orange", hex: "#f97316" },
  { name: "Yellow", hex: "#facc15" },
  { name: "Red", hex: "#ef4444" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Purple", hex: "#a855f7" },
];

interface PaddleColorPickerProps {
  selectedColor: string;
  onSelect: (color: string) => void;
  /** Swatch size — "sm" = 28px (polygon), "md" = 44px (standard) */
  size?: "sm" | "md";
  className?: string;
}

export function PaddleColorPicker({
  selectedColor,
  onSelect,
  size = "md",
  className,
}: PaddleColorPickerProps) {
  const t = useTranslations("game.waitingRoom");
  const colorName = PADDLE_COLORS.find((c) => c.hex === selectedColor)?.name ?? "Custom";
  const sizeClass = size === "sm" ? "h-7 w-7" : "h-11 w-11";

  return (
    <div className={`flex flex-col items-center gap-2 ${className ?? ""}`}>
      <span className="text-xs text-muted-foreground">
        {t("paddleColor", { color: colorName })}
      </span>
      <div className="flex flex-wrap gap-2">
        {PADDLE_COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            onClick={() => onSelect(c.hex)}
            aria-label={c.name}
            className={`${sizeClass} rounded-full border-2 transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
              selectedColor === c.hex ? "scale-110 border-white shadow-lg" : "border-white/20"
            }`}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>
    </div>
  );
}
