import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

const applicationSchema = z.object({
  productId: z.string().min(1).max(191),
  branchId: z.string().min(1).max(191),
});

async function getCustomerUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true, customer: { select: { id: true, kycStatus: true } } },
  });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getCustomerUser(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }

  const applications = await prisma.accountApplication.findMany({
    where: { customerId: user.customer.id },
    include: {
      product: { select: { name: true, type: true } },
      branch: { select: { name: true } },
      account: { select: { number: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(applications);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getCustomerUser(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }
  if (user.customer.kycStatus !== "VERIFIED") {
    return NextResponse.json({ error: "Complete identity review before applying for an account." }, { status: 403 });
  }
  const customerId = user.customer.id;

  const body: unknown = await request.json().catch(() => null);
  const parsed = applicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose an account product and branch." }, { status: 400 });
  }

  try {
    const application = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE
      `);
      const activeApplication = await transaction.accountApplication.findFirst({
        where: { customerId, status: { in: ["PENDING", "QUERY"] } },
        select: { reference: true },
      });
      if (activeApplication) return null;

      const [product, branch] = await Promise.all([
        transaction.accountProduct.findUnique({ where: { id: parsed.data.productId }, select: { id: true } }),
        transaction.branch.findUnique({ where: { id: parsed.data.branchId }, select: { id: true } }),
      ]);
      if (!product || !branch) return null;

      const created = await transaction.accountApplication.create({
        data: {
          reference: `APP-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          customerId,
          productId: product.id,
          branchId: branch.id,
        },
        select: { id: true, reference: true, status: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ACCOUNT_APPLICATION_SUBMITTED",
          target: `AccountApplication:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: session.user.id,
        category: "ACCOUNT",
        message: `Account application ${created.reference} was submitted for review.`,
      });
      return created;
    });

    if (!application) {
      return NextResponse.json(
        { error: "An application is already awaiting review, or the selected product or branch is unavailable." },
        { status: 409 },
      );
    }
    return NextResponse.json(application, { status: 201 });
  } catch (error) {
    console.error("Account application submission failed", error);
    return NextResponse.json({ error: "The account application could not be submitted." }, { status: 500 });
  }
}
