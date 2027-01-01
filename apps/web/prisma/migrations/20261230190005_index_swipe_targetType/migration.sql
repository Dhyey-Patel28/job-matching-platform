-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "Swipe_targetType_targetId_idx" ON "Swipe" ("targetType", "targetId");
