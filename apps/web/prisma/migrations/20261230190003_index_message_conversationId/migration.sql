-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "Message_conversationId_createdAt_id_idx" ON "Message" ("conversationId", "createdAt", "id");
