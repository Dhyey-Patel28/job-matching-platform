// apps/web/src/server/db.ts
import { PrismaClient } from "@prisma/client";

declare global {
  var prisma: PrismaClient | undefined;
}

// The database sleeps when nobody is around and takes a few seconds to wake. Prisma gives up
// after five, so the first visitor could get an error. A URL that sets its own limits keeps them.
function patient(url?: string) {
  if (!url || /[?&](connect|pool)_timeout=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}connect_timeout=15&pool_timeout=20`;
}

// Prevent creating multiple clients in dev (Next hot reload)
export const prisma =
  global.prisma ??
  new PrismaClient({ log: [], datasourceUrl: patient(process.env.DATABASE_URL) });

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}

export default prisma;
