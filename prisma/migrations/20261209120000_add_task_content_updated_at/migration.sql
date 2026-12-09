-- Last time a task's title or content changed (drives the "All" view).
ALTER TABLE "Task" ADD COLUMN "contentUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill from the per-field sync clock (epoch ms for "name" / "details"),
-- falling back to updatedAt for rows edited before the clock existed.
UPDATE "Task"
SET "contentUpdatedAt" = COALESCE(
  to_timestamp(
    GREATEST(
      ("fieldUpdatedAt"->>'name')::double precision,
      ("fieldUpdatedAt"->>'details')::double precision
    ) / 1000.0
  ),
  "updatedAt"
);

CREATE INDEX "Task_userId_deletedAt_contentUpdatedAt_idx" ON "Task"("userId", "deletedAt", "contentUpdatedAt");
