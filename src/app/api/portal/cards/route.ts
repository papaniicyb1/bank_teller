import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

const requestSchema = z.object({
  accountId: z.string().min(1).max(191),
  type: z.enum(["VIRTUAL", "PHYSICAL"]),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const cards = await prisma.card.findMany({
    where: { account: { customerId: user.customer.id } },
    include: { account: { select: { number: true, product: { select: { name: true } } } } },
    orderBy: { id: "desc" },
  });
  return NextResponse.json(cards);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      status: true,
      customer: { select: { id: true, kycStatus: true } },
    },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (user.customer.kycStatus !== "VERIFIED") return NextResponse.json({ error: "Identity review must be verified before requesting a card." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose an account and card type." }, { status: 400 });

  try {
    const card = await prisma.$transaction(async (transaction) => {
      const accounts = await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT "id" FROM "Account"
        WHERE "id" = ${parsed.data.accountId} AND "customerId" = ${user.customer!.id}
        FOR UPDATE
      `);
      if (!accounts.length) return "NO_ACCOUNT" as const;
      const account = await transaction.account.findUnique({
        where: { id: accounts[0].id },
        select: { status: true },
      });
      if (!account || account.status !== "ACTIVE") return "ACCOUNT_INACTIVE" as const;

      const existing = await transaction.card.findFirst({
        where: {
          accountId: parsed.data.accountId,
          type: parsed.data.type,
          status: { in: ["REQUESTED", "ACTIVE"] },
        },
        select: { id: true },
      });
      if (existing) return "ALREADY_EXISTS" as const;

      const created = await transaction.card.create({
        data: {
          accountId: parsed.data.accountId,
          type: parsed.data.type,
          status: "REQUESTED",
          last4: "",
          limitPese: 0,
        },
        select: { id: true, status: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "CARD_REQUESTED",
          target: `Card:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: session.user.id,
        category: "SERVICE",
        message: `Your ${parsed.data.type.toLowerCase()} card request was submitted for review.`,
      });
      return created;
    });

    if (card === "NO_ACCOUNT") return NextResponse.json({ error: "The selected account was not found." }, { status: 404 });
    if (card === "ACCOUNT_INACTIVE") return NextResponse.json({ error: "Cards can only be requested for active accounts." }, { status: 409 });
    if (card === "ALREADY_EXISTS") return NextResponse.json({ error: "A request or active card of this type already exists for the account." }, { status: 409 });
    return NextResponse.json(card, { status: 201 });
  } catch (error) {
    console.error("Card request failed", error);
    return NextResponse.json({ error: "The card request could not be submitted." }, { status: 500 });
  }
}
