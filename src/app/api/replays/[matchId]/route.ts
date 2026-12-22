export const dynamic = "force-dynamic";

import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";
import { REPLAY_VERSION } from "@/server/game/replay-recorder";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  try {
    const { matchId } = await params;
    if (!/^[a-z0-9]{20,32}$/i.test(matchId)) {
      return NextResponse.json({ error: "Invalid match id" }, { status: 400 });
    }

    const replay = await prisma.replay.findUnique({ where: { matchId } });
    if (!replay || replay.version !== REPLAY_VERSION) {
      return NextResponse.json(
        { error: "Replay not found" },
        { status: 404 },
      );
    }

    const payload = JSON.parse(gunzipSync(Buffer.from(replay.data)).toString());
    return NextResponse.json({ data: payload });
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Replay fetch failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
