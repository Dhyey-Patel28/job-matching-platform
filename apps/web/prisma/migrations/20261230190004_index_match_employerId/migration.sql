-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "Match_employerId_idx" ON "Match" ("employerId");
