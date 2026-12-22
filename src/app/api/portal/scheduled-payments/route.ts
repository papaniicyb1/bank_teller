import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { parseUsdToMinorUnits } from "@/lib/money";
import { scheduledPaymentSchema } from "@/lib/scheduled-payment-validation";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { createUserNotification } from "@/server/services/notifications";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const schedules = await prisma.scheduledPayment.findMany({
    where: { customerId: user.customer.id },
    include: { account: { select: { number: true } } },
    orderBy: [{ nextRunAt: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  return NextResponse.json(schedules.map((schedule) => ({
    id: schedule.id,
    accountNumber: schedule.account.number,
    type: schedule.type,
    accountReference: schedule.accountReference,
    amount: schedule.amount,
    frequency: schedule.frequency,
    nextRunAt: schedule.nextRunAt.toISOString(),
    lastRunAt: schedule.lastRunAt?.toISOString() ?? null,
    remainingRuns: schedule.remainingRuns,
    lastError: schedule.lastError,
    status: schedule.status,
  })));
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
      customer: { select: { id: true, kycStatus: true, userId: true } },
    },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (user.customer.kycStatus !== "VERIFIED") return NextResponse.json({ error: "Verified customer status is required." }, { status: 403 });
  if (!user.otpEnabled || !user.otpSecret) return NextResponse.json({ error: "Set up an authenticator before scheduling a payment." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = scheduledPaymentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the scheduled payment details and try again." }, { status: 400 });

  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
    if (amountMinorUnits === 0) return NextResponse.json({ error: "Payment amount must be greater than zero." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }

  const firstRunAt = new Date(`${parsed.data.firstRunDate}T00:00:00.000Z`);
  if (Number.isNaN(firstRunAt.getTime()) || firstRunAt.toISOString().slice(0, 10) !== parsed.data.firstRunDate) {
    return NextResponse.json({ error: "Choose a valid scheduled date." }, { status: 400 });
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const latestDate = new Date(today);
  latestDate.setUTCDate(latestDate.getUTCDate() + 365);
  const earliestDate = new Date(today);
  earliestDate.setUTCDate(earliestDate.getUTCDate() + 1);
  if (firstRunAt < earliestDate || firstRunAt > latestDate) {
    return NextResponse.json({ error: "Choose a date between tomorrow and one year from today." }, { status: 400 });
  }

  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  try {
    const account = await prisma.account.findFirst({
      where: { number: parsed.data.accountNumber, customerId: user.customer.id, status: "ACTIVE" },
      select: { id: true },
    });
    if (!account) return NextResponse.json({ error: "Select an active account linked to your profile." }, { status: 404 });

    const schedule = await prisma.$transaction(async (transaction) => {
      const created = await transaction.scheduledPayment.create({
        data: {
          requestKey: parsed.data.requestKey,
          customerId: user.customer!.id,
          accountId: account.id,
          type: parsed.data.type,
          accountReference: parsed.data.accountReference,
          amount: amountMinorUnits,
          frequency: parsed.data.frequency,
          dayOfMonth: firstRunAt.getUTCDate(),
          remainingRuns: parsed.data.frequency === "MONTHLY" ? 12 : 1,
          nextRunAt: firstRunAt,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "SCHEDULED_PAYMENT_CREATED",
          target: `ScheduledPayment:${created.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: user.customer!.userId,
        category: "SERVICE",
        message: `Your simulated ${parsed.data.frequency.toLowerCase()} bill payment was scheduled. The demo will not contact an external biller.`,
      });
      return created;
    });
    await clearLoginFailures(user.email, clientIp);
    return NextResponse.json({
      id: schedule.id,
      status: schedule.status,
      nextRunAt: schedule.nextRunAt.toISOString(),
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.scheduledPayment.findUnique({
        where: { requestKey: parsed.data.requestKey },
        select: { id: true, status: true, nextRunAt: true, customerId: true },
      });
      if (existing?.customerId === user.customer.id) {
        return NextResponse.json({
          id: existing.id,
          status: existing.status,
          nextRunAt: existing.nextRunAt.toISOString(),
        });
      }
      return NextResponse.json({ error: "This request key has already been used." }, { status: 409 });
    }
    console.error("Scheduled payment creation failed", error);
    return NextResponse.json({ error: "The scheduled payment could not be created." }, { status: 500 });
  }
}
