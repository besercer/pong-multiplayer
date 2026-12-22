-- DropIndex (redundant: @unique already creates an index)
DROP INDEX IF EXISTS "User_email_idx";

-- DropIndex (replaced by composite index below)
DROP INDEX IF EXISTS "MatchPlayer_userId_idx";

-- CreateIndex (composite for leaderboard aggregation queries)
CREATE INDEX "MatchPlayer_userId_isWinner_idx" ON "MatchPlayer"("userId", "isWinner");
