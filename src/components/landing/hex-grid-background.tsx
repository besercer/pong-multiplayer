"use client";

import { useEffect, useRef } from "react";

/** Flat-top hexagon circumradius (center to vertex) */
const HEX_RADIUS = 55;
/** Gap between adjacent hexagons — glow bleeds through here */
const HEX_GAP = 4;
/** Dark fill that blocks the background glow — creates the "plate" look */
const HEX_FILL = "rgba(10, 12, 24, 0.93)";
/** Subtle cyan edge stroke on each hex */
const EDGE_COLOR = "rgba(0, 200, 255, 0.10)";
const EDGE_WIDTH = 0.7;

function drawHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function HexGridBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function render() {
      if (!canvas || !ctx) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      const r = HEX_RADIUS;
      const innerR = r - HEX_GAP;
      // Flat-top hex grid spacing
      const colStep = r * 1.5;
      const rowStep = r * Math.sqrt(3);

      const cols = Math.ceil(w / colStep) + 2;
      const rows = Math.ceil(h / rowStep) + 2;

      // Pass 1: Fill all hexagons (dark plates that block glow)
      ctx.fillStyle = HEX_FILL;
      for (let col = -1; col <= cols; col++) {
        for (let row = -1; row <= rows; row++) {
          const cx = col * colStep;
          const cy =
            row * rowStep + (Math.abs(col) % 2 === 1 ? rowStep / 2 : 0);
          drawHex(ctx, cx, cy, innerR);
          ctx.fill();
        }
      }

      // Pass 2: Subtle edge strokes (faint cyan outline on each hex)
      ctx.strokeStyle = EDGE_COLOR;
      ctx.lineWidth = EDGE_WIDTH;
      for (let col = -1; col <= cols; col++) {
        for (let row = -1; row <= rows; row++) {
          const cx = col * colStep;
          const cy =
            row * rowStep + (Math.abs(col) % 2 === 1 ? rowStep / 2 : 0);
          drawHex(ctx, cx, cy, innerR);
          ctx.stroke();
        }
      }
    }

    render();

    const ro = new ResizeObserver(render);
    ro.observe(canvas);

    return () => ro.disconnect();
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ zIndex: 0 }}
      aria-hidden="true"
    />
  );
}
