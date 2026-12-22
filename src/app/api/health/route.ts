export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getRedis } from "@/lib/redis";
import { logger } from "@/lib/logger";

const PROBE_TIMEOUT_MS = 2000;

type ComponentStatus = "ok" | "error";

function withTimeout<T>(probe: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    probe,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("probe timeout")), ms);
    }),
  ]);
}

async function probeDatabase(): Promise<ComponentStatus> {
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, PROBE_TIMEOUT_MS);
    return "ok";
  } catch (err) {
    logger.error({ err: (err as Error).message }, "Health check: database probe failed");
    return "error";
  }
}

async function probeRedis(): Promise<ComponentStatus> {
  try {
    await withTimeout(getRedis().ping(), PROBE_TIMEOUT_MS);
    return "ok";
  } catch (err) {
    logger.error({ err: (err as Error).message }, "Health check: redis probe failed");
    return "error";
  }
}

export async function GET() {
  const [database, redis] = await Promise.all([probeDatabase(), probeRedis()]);
  const healthy = database === "ok" && redis === "ok";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      components: { database, redis },
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
