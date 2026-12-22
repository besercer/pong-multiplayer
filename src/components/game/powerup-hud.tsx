"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ActiveEffect, PlayerSide, PowerUpType } from "@/types/game";

// ─── Power-Up Display Config ─────────────────────────────────

const POWERUP_DURATION_MS = 10_000;

const POWERUP_ICONS: Record<PowerUpType, { icon: string; color: string }> = {
  "wide-paddle": { icon: "↔", color: "bg-green-500" },
  "shrink-opponent": { icon: "↕", color: "bg-red-500" },
  "speed-ball": { icon: "⚡", color: "bg-amber-500" },
  "slow-ball": { icon: "🐢", color: "bg-blue-500" },
  shield: { icon: "🛡", color: "bg-purple-500" },
  "multi-ball": { icon: "⊙", color: "bg-cyan-500" },
  "invert-controls": { icon: "🔀", color: "bg-fuchsia-500" },
  "curve-ball": { icon: "🌀", color: "bg-teal-500" },
};

const POWERUP_LABEL_KEYS: Record<PowerUpType, string> = {
  "wide-paddle": "wide",
  "shrink-opponent": "shrink",
  "speed-ball": "speed",
  "slow-ball": "slow",
  shield: "shield",
  "multi-ball": "multi",
  "invert-controls": "invert",
  "curve-ball": "curve",
};

// ─── Effect Badge ────────────────────────────────────────────

function EffectBadge({ effect, compact }: { effect: ActiveEffect; compact: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const t = useTranslations("game.powerupHud");

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  const config = POWERUP_ICONS[effect.type] ?? { icon: "?", color: "bg-gray-500" };
  const remaining = Math.max(0, effect.expiresAt - now);
  const fraction = remaining / POWERUP_DURATION_MS;
  const isExpiring = remaining < 2000;

  if (remaining <= 0) return null;

  return (
    <div
      className={`flex items-center gap-1.5 rounded border border-border/50 bg-arcade-dark/90 px-1.5 py-1 text-xs ${
        isExpiring ? "animate-pulse" : ""
      } motion-reduce:animate-none`}
    >
      <span className="text-sm" aria-hidden="true">{config.icon}</span>
      {!compact && (
        <span className="text-muted-foreground">{t(POWERUP_LABEL_KEYS[effect.type])}</span>
      )}
      <div className="h-1 w-6 overflow-hidden rounded-full bg-muted sm:w-8">
        <div
          className={`h-full ${config.color} transition-[width] duration-100`}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
      {!compact && (
        <span className="min-w-[2ch] text-right tabular-nums text-muted-foreground">
          {Math.ceil(remaining / 1000)}s
        </span>
      )}
    </div>
  );
}

// ─── Power-Up HUD ────────────────────────────────────────────

interface PowerUpHudProps {
  activeEffects: ActiveEffect[];
  mySide: PlayerSide | null;
}

export function PowerUpHud({ activeEffects, mySide }: PowerUpHudProps) {
  if (!activeEffects || activeEffects.length === 0) return null;

  const leftEffects = activeEffects.filter((e) => e.side === "left");
  const rightEffects = activeEffects.filter((e) => e.side === "right");

  const myEffects = mySide === "left" ? leftEffects : rightEffects;
  const theirEffects = mySide === "left" ? rightEffects : leftEffects;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-2">
      {/* My effects (left side of HUD) */}
      <div className="flex flex-wrap gap-1">
        {myEffects.map((effect) => (
          <EffectBadge
            key={`${effect.type}-${effect.side}`}
            effect={effect}
            compact={false}
          />
        ))}
      </div>

      {/* Opponent effects (right side of HUD) */}
      <div className="flex flex-wrap justify-end gap-1">
        {theirEffects.map((effect) => (
          <EffectBadge
            key={`${effect.type}-${effect.side}`}
            effect={effect}
            compact={false}
          />
        ))}
      </div>
    </div>
  );
}
