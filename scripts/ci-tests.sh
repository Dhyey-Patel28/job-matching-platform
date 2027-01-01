#!/usr/bin/env bash
# Runs the account and privacy tests against the built app and an empty local database.
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
npx prisma migrate deploy
VERCEL=1 npx next start -p 3400 > /tmp/app.log 2>&1 &
app=$!
trap 'kill $app 2>/dev/null || true' EXIT
for _ in $(seq 30); do curl -fs -o /dev/null http://localhost:3400/api/health && break; sleep 1; done
npm test || { tail -50 /tmp/app.log; exit 1; }
