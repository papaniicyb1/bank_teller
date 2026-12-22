import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { siteConfig } from "@/config/site";
import { getClientIp, clearLoginFailures, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { beneficiarySchema } from "@/lib/beneficiary-validation";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";

const demoBankName = `${siteConfig.brand} (demo)`;

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const beneficiaries = await prisma.beneficiary.findMany({
    where: { customerId: user.customer.id },
    select: { id: true, name: true, bank: true, accountNumber: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(beneficiaries);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      email: true,
      role: true,
      status: true,
      otpEnabled: true,
      otpSecret: true,
      customer: { select: { id: true } },
    },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (!user.otpEnabled || !user.otpSecret) return NextResponse.json({ error: "Set up an authenticator before adding a beneficiary." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = beneficiarySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a name, valid demo account number and authenticator code." }, { status: 400 });

  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  const destination = await prisma.account.findFirst({
    where: {
      number: parsed.data.accountNumber,
      status: "ACTIVE",
      customerId: { not: user.customer.id },
    },
    select: { number: true },
  });
  if (!destination) {
    return NextResponse.json({ error: "Only another active demo account can be verified as a beneficiary." }, { status: 404 });
  }

  try {
    const beneficiary = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT "id" FROM "Customer" WHERE "id" = ${user.customer!.id} FOR UPDATE
      `);
      const duplicate = await transaction.beneficiary.findFirst({
        where: { customerId: user.customer!.id, accountNumber: destination.number },
        select: { id: true },
      });
      if (duplicate) return "ALREADY_EXISTS" as const;

      const created = await transaction.beneficiary.create({
        data: {
          customerId: user.customer!.id,
          name: parsed.data.name,
          bank: demoBankName,
          accountNumber: destination.number,
        },
        select: { id: true, name: true, bank: true, accountNumber: true, createdAt: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "BENEFICIARY_VERIFIED",
          target: `Beneficiary:${created.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      return created;
    });
    if (beneficiary === "ALREADY_EXISTS") {
      return NextResponse.json({ error: "This account is already saved as a beneficiary." }, { status: 409 });
    }
    await clearLoginFailures(user.email, clientIp);
    return NextResponse.json(beneficiary, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "This account is already saved as a beneficiary." }, { status: 409 });
    }
    console.error("Beneficiary creation failed", error);
    return NextResponse.json({ error: "The beneficiary could not be saved." }, { status: 500 });
  }
}