-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "Job_employerUserId_createdAt_id_idx" ON "Job" ("employerUserId", "createdAt", "id");
