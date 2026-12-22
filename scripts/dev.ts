/**
 * Dev script: runs Next.js dev server + WebSocket server concurrently.
 * Usage: npx tsx scripts/dev.ts
 */

import { config } from "dotenv";
import { spawn, type ChildProcess } from "child_process";

// Load .env.local so WS server gets ALLOWED_ORIGINS, WS_PORT, etc.
config({ path: ".env.local" });

const processes: ChildProcess[] = [];

function startProcess(name: string, command: string, args: string[]): void {
  const proc = spawn(command, args, {
    stdio: "pipe",
    shell: true,
    env: { ...process.env, FORCE_COLOR: "1" },
  });

  processes.push(proc);

  const prefix = `[${name}]`;

  proc.stdout?.on("data", (data: Buffer) => {
    const lines = data.toString().trim().split("\n");
    for (const line of lines) {
      console.log(`${prefix} ${line}`);
    }
  });

  proc.stderr?.on("data", (data: Buffer) => {
    const lines = data.toString().trim().split("\n");
    for (const line of lines) {
      console.error(`${prefix} ${line}`);
    }
  });

  proc.on("exit", (code) => {
    console.log(`${prefix} exited with code ${code}`);
    shutdown();
  });
}

function shutdown(): void {
  for (const proc of processes) {
    if (!proc.killed) {
      proc.kill("SIGTERM");
    }
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// Explicit ports (#261): without -p, a taken port 3000 makes Next silently
// grab 3001 — the WS server then dies with EADDRINUSE and every WS feature
// breaks with no obvious cause. Explicit ports fail loudly instead.
const nextPort = process.env.PORT ?? "3000";
const wsPort = process.env.WS_PORT ?? "3001";

// Start Next.js dev server
startProcess("next", "npx", ["next", "dev", "--turbopack", "-p", nextPort]);

// Start WebSocket server
startProcess("ws", "npx", ["tsx", "src/server/index.ts"]);

console.log("─── Dev servers starting ───");
console.log(`  Next.js:   http://localhost:${nextPort}`);
console.log(`  WebSocket: ws://localhost:${wsPort}`);
console.log("────────────────────────────");
