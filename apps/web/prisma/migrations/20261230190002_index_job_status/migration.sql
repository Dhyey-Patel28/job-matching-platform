-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "Job_status_isPublic_createdAt_id_idx" ON "Job" ("status", "isPublic", "createdAt", "id");
