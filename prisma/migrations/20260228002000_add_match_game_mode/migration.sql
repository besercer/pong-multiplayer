-- AlterTable
ALTER TABLE "Match" ADD COLUMN "gameMode" TEXT;

-- CreateIndex
CREATE INDEX "Match_gameMode_idx" ON "Match"("gameMode");
