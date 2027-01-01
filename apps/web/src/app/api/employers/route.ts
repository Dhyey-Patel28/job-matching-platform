import { prisma } from "@/server/db";
import { getSessionUser } from "@/server/auth";
import { reachable } from "@/server/visit";
import { route } from "@/server/api";

export const GET = route(async () => {
  const me = await getSessionUser();
  const profiles = await prisma.employerProfile.findMany({
    where: {
      user: {
        profileMode: { in: ["employer", "both"] },
        emailVerified: true,
        ...reachable(me),
        ...(me && {
          blocksMade: { none: { blockedId: me.id } },
          blocksReceived: { none: { blockerId: me.id } },
        }),
      },
    },
    select: {
      userId: true,
      companyName: true,
      hiringFor: true,
      location: true,
      website: true,
      _count: {
        select: { jobs: { where: { status: "open", isPublic: true } } },
      },
    },
  });
  return Response.json({
    employers: profiles.map((p) => ({
      id: p.userId,
      name: p.companyName || "Unnamed company",
      industry: p.hiringFor || "",
      openRoles: p._count.jobs,
      location: p.location || "Location unspecified",
      benefits: [],
      website:
        p.website && /^https?:\/\//i.test(p.website) ? p.website : undefined,
    })),
  });
});
