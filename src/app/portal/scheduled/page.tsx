import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ScheduledPaymentWorkspace } from "@/components/portal/scheduled-payment-workspace";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export default async function CustomerScheduledPaymentsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER" || !user.customer) redirect("/login");

  const [accounts, schedules] = await Promise.all([
    prisma.account.findMany({
      where: { customerId: user.customer.id, status: "ACTIVE" },
      select: { number: true, product: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.scheduledPayment.findMany({
      where: { customerId: user.customer.id },
      include: { account: { select: { number: true } } },
      orderBy: [{ nextRunAt: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);

  return (
    <section className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Scheduled payments</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Schedules are simulated instructions. The configured scheduler posts internal demo ledger
          transactions only; no real biller is contacted and no real payment is made.
        </p>
      </div>
      <ScheduledPaymentWorkspace
        processorConfigured={Boolean(env.CRON_SECRET ?? env.SCHEDULED_PAYMENT_CRON_SECRET)}
        accounts={accounts.map((account) => ({ number: account.number, product: account.product.name }))}
        schedules={schedules.map((schedule) => ({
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
        }))}
      />
    </section>
  );
}
