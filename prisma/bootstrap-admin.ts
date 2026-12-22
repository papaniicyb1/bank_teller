import { randomUUID } from "node:crypto";
import { Prisma, UserRole, UserStatus } from "@prisma/client";
import { hash } from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "../src/lib/auth-validation";
import { prisma } from "../src/lib/prisma";
import { createTotpSecret, encryptTotpSecret } from "../src/lib/security/totp";

const bootstrapSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  password: passwordSchema,
});

async function main() {
  const parsed = bootstrapSchema.safeParse({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    phone: process.env.BOOTSTRAP_ADMIN_PHONE,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    throw new Error("Set a valid BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PHONE, and strong BOOTSTRAP_ADMIN_PASSWORD.");
  }

  const secret = createTotpSecret();
  const user = await prisma.$transaction(
    async (transaction) => {
      const existingAdmin = await transaction.user.findFirst({
        where: { role: UserRole.SUPER_ADMIN },
        select: { id: true },
      });
      if (existingAdmin) {
        throw new Error("A super admin already exists; bootstrap is allowed only once.");
      }

      const branch = await transaction.branch.upsert({
        where: { code: "ACC" },
        update: {
          name: "Austin Central (demo)",
          location: "Fictional demo location, Austin, TX",
        },
        create: {
          name: "Austin Central (demo)",
          code: "ACC",
          location: "Fictional demo location, Austin, TX",
        },
        select: { id: true },
      });

      return transaction.user.create({
        data: {
          email: parsed.data.email,
          phone: parsed.data.phone,
          passwordHash: await hash(parsed.data.password, 12),
          role: UserRole.SUPER_ADMIN,
          status: UserStatus.ACTIVE,
          otpSecret: encryptTotpSecret(secret),
          otpEnabled: true,
          staff: {
            create: {
              staffNumber: `BOOT-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
              branchId: branch.id,
            },
          },
        },
        select: { email: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  console.log("Bootstrap staff account created.");
  console.log(`Email: ${user.email}`);
  console.log("Add this key to an authenticator app as a 6-digit, 30-second TOTP. It cannot be recovered later:");
  console.log(secret);
}

main()
  .catch((error) => {
    console.error("First-admin bootstrap failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
