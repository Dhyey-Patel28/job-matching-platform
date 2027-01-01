-- Separate migrations keep each concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "PasswordResetToken_userId_idx" ON "PasswordResetToken" ("userId");
