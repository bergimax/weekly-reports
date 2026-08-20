-- Postgres unique constraints don't dedupe NULLs (NULL <> NULL), so the
-- declarative @@unique([cycleId, targetUserId]) in schema.prisma does NOT
-- stop multiple group-feedback rows (targetUserId IS NULL) from existing
-- for the same cycle. A partial unique index is the actual DB-level
-- constraint for that case; Prisma's schema language can't express partial
-- indexes, hence this hand-written migration instead of a schema change.
CREATE UNIQUE INDEX "Feedback_cycleId_group_feedback_key"
ON "Feedback" ("cycleId")
WHERE "targetUserId" IS NULL;
