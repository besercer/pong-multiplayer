"use client";

import { useCallback, useState, type ReactNode } from "react";
import { HeroPongCanvas } from "./hero-pong-canvas";

/**
 * Arcade attract mode: a self-playing Pong match fills the hero while the
 * server-rendered headline and CTAs sit inside the arena — like the title
 * screen of a cabinet running its demo loop. Scores tick up as the demo
 * plays; the canvas freezes to a static frame under prefers-reduced-motion.
 */
export function AttractMode({ children }: { children: ReactNode }) {
  const [scores, setScores] = useState({ left: 0, right: 0 });

  const handleScore = useCallback((side: "left" | "right") => {
    setScores((prev) => ({ ...prev, [side]: (prev[side] + 1) % 100 }));
  }, []);

  return (
    <div className="crt-overlay relative overflow-hidden">
      {/* Demo match — behind everything */}
      <div className="absolute inset-0" aria-hidden="true">
        <HeroPongCanvas onScore={handleScore} />
      </div>

      {/* Demo scoreboard — pixel digits like the original cabinet */}
      <div
        className="pointer-events-none absolute inset-x-0 top-6 flex justify-center gap-16 font-pixel text-2xl text-foreground/20 sm:top-8 sm:gap-24 sm:text-3xl"
        aria-hidden="true"
      >
        <span data-testid="attract-score-left">{String(scores.left).padStart(2, "0")}</span>
        <span data-testid="attract-score-right">{String(scores.right).padStart(2, "0")}</span>
      </div>

      {/* Bottom fade into the page background */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-arcade-black"
        aria-hidden="true"
      />

      {/* Hero content — above the demo */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
