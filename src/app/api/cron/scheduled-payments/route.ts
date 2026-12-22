import { NextResponse } from "next/server";
import { isTrustedVercelCronRequest } from "@/lib/cron-auth";
import { env } from "@/lib/env";
import { getNextScheduledDate, scheduledPaymentIdempotencyKey } from "@/lib/scheduled-payments";
import { prisma } from "@/lib/prisma";
import { postBillPayment } from "@/server/services/ledger";

async function processScheduledPayments(request: Request) {
  const secret = env.CRON_SECRET ?? env.SCHEDULED_PAYMENT_CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Scheduled payment processing is not configured." }, { status: 503 });
  }
  if (!isTrustedVercelCronRequest(request, secret, process.env.VERCEL === "1")) {
    return NextResponse.json({ error: "Scheduled payment processing authorization is required." }, { status: 401 });
  }

  const now = new Date();
  await prisma.apiRateLimit.deleteMany({
    where: { updatedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
  });
  const expiredClaim = new Date(now.getTime() - 5 * 60 * 1000);
  const dueSchedules = await prisma.scheduledPayment.findMany({
    where: {
      OR: [
        { status: "ACTIVE", nextRunAt: { lte: now } },
        { status: "PROCESSING", processingStartedAt: { lte: expiredClaim } },
      ],
    },
    include: {
      account: { select: { number: true } },
      customer: { select: { userId: true } },
    },
    orderBy: { nextRunAt: "asc" },
    take: 100,
  });
  let processed = 0;
  let failed = 0;

  for (const schedule of dueSchedules) {
    const claim = await prisma.scheduledPayment.updateMany({
      where: schedule.status === "ACTIVE"
        ? { id: schedule.id, status: "ACTIVE", nextRunAt: schedule.nextRunAt }
        : {
            id: schedule.id,
            status: "PROCESSING",
            nextRunAt: schedule.nextRunAt,
            processingStartedAt: { lte: expiredClaim },
          },
      data: { status: "PROCESSING", processingStartedAt: now, lastError: null },
    });
    if (claim.count !== 1) continue;

    try {
      await postBillPayment({
        accountNumber: schedule.account.number,
        amountMinorUnits: schedule.amount,
        initiatedBy: schedule.customer.userId,
        idempotencyKey: scheduledPaymentIdempotencyKey(schedule.id, schedule.nextRunAt),
        customerId: schedule.customerId,
        billerType: schedule.type,
        accountReference: schedule.accountReference,
      });
      const remainingRuns = schedule.remainingRuns - 1;
      const nextRunAt = remainingRuns > 0
        ? getNextScheduledDate(schedule.nextRunAt, schedule.frequency, schedule.dayOfMonth)
        : null;
      await prisma.scheduledPayment.updateMany({
        where: {
          id: schedule.id,
          status: "PROCESSING",
          nextRunAt: schedule.nextRunAt,
          processingStartedAt: now,
        },
        data: {
          remainingRuns,
          lastRunAt: schedule.nextRunAt,
          nextRunAt: nextRunAt ?? schedule.nextRunAt,
          status: nextRunAt ? "ACTIVE" : "COMPLETED",
          processingStartedAt: null,
          lastError: null,
        },
      });
      processed += 1;
    } catch (error) {
      failed += 1;
      await prisma.scheduledPayment.updateMany({
        where: {
          id: schedule.id,
          status: "PROCESSING",
          nextRunAt: schedule.nextRunAt,
          processingStartedAt: now,
        },
        data: {
          status: "FAILED",
          processingStartedAt: null,
          lastError: "Processing failed. No external biller was contacted; contact demo support.",
        },
      });
      console.error("Scheduled demo payment failed", { scheduleId: schedule.id, error });
    }
  }

  return NextResponse.json({ processed, failed });
}

export const GET = processScheduledPayments;
export const POST = processScheduledPayments;
