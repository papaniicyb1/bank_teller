import { Prisma, UserRole } from "@prisma/client";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "../src/lib/prisma";
import { createTotpSecret, encryptTotpSecret } from "../src/lib/security/totp";

const resetSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(1)
    .max(72)
    .refine((value) => new TextEncoder().encode(value).length <= 72),
});

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain || local.length < 2) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}

async function main() {
  const parsed = resetSchema.safeParse({
    email: process.env.RESET_ADMIN_EMAIL,
    password: process.env.RESET_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    const invalidFields = parsed.error.issues
      .map((issue) => String(issue.path[0]))
      .filter((field, index, fields) => fields.indexOf(field) === index);
    throw new Error(`Invalid recovery input: ${invalidFields.join(", ")}`);
  }

  const secret = createTotpSecret();
  const user = await prisma.$transaction(
    async (transaction) => {
      const admin = await transaction.user.findUnique({
        where: { email: parsed.data.email },
        select: {
          id: true,
          role: true,
          status: true,
          passwordHash: true,
        },
      });
      if (
        !admin ||
        admin.role !== UserRole.SUPER_ADMIN ||
        admin.status !== "ACTIVE"
      ) {
        const superAdmins = await transaction.user.findMany({
          where: { role: UserRole.SUPER_ADMIN },
          select: { email: true, status: true },
          orderBy: { createdAt: "asc" },
        });
        if (superAdmins.length) {
          const masked = superAdmins
            .map((candidate) => `${maskEmail(candidate.email)} (${candidate.status})`)
            .join(", ");
          throw new Error(
            `No matching active super-admin was found. Existing super-admins: ${masked}`,
          );
        }
        throw new Error("A matching active super-admin account was not found.");
      }
      if (!(await compare(parsed.data.password, admin.passwordHash))) {
        throw new Error("The password did not match the super-admin account.");
      }

      const updated = await transaction.user.update({
        where: { id: admin.id },
        data: {
          otpSecret: encryptTotpSecret(secret),
          otpEnabled: true,
          authVersion: { increment: 1 },
        },
        select: { email: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: admin.id,
          action: "ADMIN_TOTP_RESET",
          target: `User:${admin.id}`,
          ipAddress: "local-recovery",
        },
      });
      return updated;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  console.log("Super-admin authenticator reset.");
  console.log(`Email: ${user.email}`);
  console.log("Add this fresh key to an authenticator app as a 6-digit, 30-second TOTP:");
  console.log(secret);
}

main()
  .catch((error) => {
    console.error("Super-admin authenticator reset failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
