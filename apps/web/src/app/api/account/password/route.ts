import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db";
import { ApiError, body, route } from "@/server/api";
import { confirmPassword, requireUser, startSession } from "@/server/auth";
import { changePassword } from "@/server/validation";

export const POST = route(async (req) => {
  const { id, remember } = await requireUser();
  const { currentPassword, newPassword } = await body(req, changePassword);
  const oldHash = await confirmPassword(id, currentPassword);
  if (currentPassword === newPassword)
    throw new ApiError(400, "Choose a password you are not using now.");
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const user = await prisma.$transaction(async (tx) => {
    // Matching the old hash means two changes at once cannot both succeed.
    const { count } = await tx.user.updateMany({
      where: { id, passwordHash: oldHash, deletedAt: null },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
    if (!count)
      throw new ApiError(409, "Your password was just changed. Sign in again.");
    await tx.passwordResetToken.updateMany({
      where: { userId: id, used: false },
      data: { used: true },
    });
    return tx.user.findUniqueOrThrow({
      where: { id },
      select: { id: true, sessionVersion: true },
    });
  });
  const response = NextResponse.json({
    ok: true,
    message: "Password changed. Your other devices are signed out.",
  });
  startSession(response, user, remember);
  return response;
});
