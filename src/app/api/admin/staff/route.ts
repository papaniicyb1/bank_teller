import { Prisma, UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { siteConfig } from "@/config/site";
import { passwordSchema } from "@/lib/auth-validation";
import { prisma } from "@/lib/prisma";
import { createTotpSecret, encryptTotpSecret } from "@/lib/security/totp";

const staffRoles: UserRole[] = ["TELLER", "CUSTOMER_SERVICE", "LOAN_OFFICER", "BRANCH_MANAGER", "COMPLIANCE_OFFICER"];
const inviteSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  staffNumber: z.string().trim().min(2).max(32).regex(/^[A-Za-z0-9-]+$/),
  role: z.enum(["TELLER", "CUSTOMER_SERVICE", "LOAN_OFFICER", "BRANCH_MANAGER", "COMPLIANCE_OFFICER"]),
  branchId: z.string().min(1).max(191),
  password: passwordSchema,
});

async function getSuperAdmin(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true },
  });
  return user?.role === "SUPER_ADMIN" && user.status === "ACTIVE";
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await getSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });

  const [staff, branches] = await Promise.all([
    prisma.staff.findMany({
      include: {
        branch: { select: { id: true, name: true } },
        user: { select: { id: true, email: true, phone: true, role: true, status: true, createdAt: true } },
      },
      orderBy: { staffNumber: "asc" },
      take: 200,
    }),
    prisma.branch.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({ staff, branches });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await getSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check staff details, branch and password requirements." }, { status: 400 });
  if (!staffRoles.includes(parsed.data.role)) return NextResponse.json({ error: "Select a supported staff role." }, { status: 400 });
  const branch = await prisma.branch.findUnique({ where: { id: parsed.data.branchId }, select: { id: true } });
  if (!branch) return NextResponse.json({ error: "Select an existing branch." }, { status: 400 });

  try {
    const secret = createTotpSecret();
    const created = await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email: parsed.data.email,
          phone: parsed.data.phone,
          passwordHash: await hash(parsed.data.password, 12),
          role: parsed.data.role,
          status: "PENDING_OTP",
          otpSecret: encryptTotpSecret(secret),
          staff: {
            create: {
              staffNumber: parsed.data.staffNumber,
              branchId: parsed.data.branchId,
            },
          },
        },
        select: { id: true, email: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "STAFF_INVITED",
          target: `User:${user.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      return user;
    });

    const issuer = encodeURIComponent(`${siteConfig.brand} Demo`);
    const label = encodeURIComponent(`${siteConfig.brand} Demo:${created.email}`);
    const provisioningUri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&digits=6&period=30`;
    return NextResponse.json({
      staff: { id: created.id, email: created.email },
      provisioningUri,
      instructions: "Give the temporary password and provisioning URI to the staff member through separate secure channels. After scanning the URI, they visit /admin/activate and verify a code before access is activated.",
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email, phone or staff number is already in use." }, { status: 409 });
    }
    console.error("Staff invitation failed", error);
    return NextResponse.json({ error: "Staff invitation could not be completed." }, { status: 500 });
  }
}
