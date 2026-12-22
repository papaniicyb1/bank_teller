import { randomUUID } from "node:crypto";
import { Prisma, UserRole, UserStatus } from "@prisma/client";
import { hash } from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "../src/lib/auth-validation";
import { prisma } from "../src/lib/prisma";
import {
  createTotpSecret,
  decryptTotpSecret,
  encryptTotpSecret,
} from "../src/lib/security/totp";

const provisionSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  password: passwordSchema,
});

async function main() {
  const parsed = provisionSchema.safeParse({
    email: process.env.PROVISION_ADMIN_EMAIL,
    phone: process.env.PROVISION_ADMIN_PHONE,
    password: process.env.PROVISION_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    const invalidFields = parsed.error.issues
      .map((issue) => String(issue.path[0]))
      .filter((field, index, fields) => fields.indexOf(field) === index);
    const requirements: Record<string, string> = {
      email: "use a valid email address (maximum 254 characters)",
      phone: "use E.164 format, such as +233 followed by the number",
      password: "use 12-72 bytes with at least one lowercase letter, uppercase letter, and number",
    };
    const details = invalidFields
      .map((field) => `${field}: ${requirements[field] ?? "invalid value"}`)
      .join("; ");
    throw new Error(`Invalid provisioning input (${details}). No database changes were made.`);
  }

  const existingOtpUser = await prisma.user.findFirst({
    where: { otpSecret: { not: null } },
    select: { otpSecret: true },
  });
  if (existingOtpUser?.otpSecret) {
    decryptTotpSecret(existingOtpUser.otpSecret);
  }

  const secret = createTotpSecret();
  const user = await prisma.$transaction(
    async (transaction) => {
      const existingUser = await transaction.user.findFirst({
        where: {
          OR: [{ email: parsed.data.email }, { phone: parsed.data.phone }],
        },
        select: { id: true },
      });
      if (existingUser) {
        throw new Error(
          "A user already exists with the supplied email or phone; no account was changed.",
        );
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

      const createdUser = await transaction.user.create({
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
              staffNumber: `REC-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
              branchId: branch.id,
            },
          },
        },
        select: { id: true, email: true },
      });

      await transaction.auditLog.create({
        data: {
          actorId: createdUser.id,
          action: "ADMIN_LOCAL_PROVISION",
          target: `User:${createdUser.id}`,
          ipAddress: "local-recovery",
        },
      });
      return createdUser;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  console.log("New super-admin account created.");
  console.log(`Email: ${user.email}`);
  console.log("Add this key to an authenticator app as a 6-digit, 30-second TOTP. It cannot be recovered later:");
  console.log(secret);
}

main()
  .catch((error) => {
    console.error("Super-admin provisioning failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
