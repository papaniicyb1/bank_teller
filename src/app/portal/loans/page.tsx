import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoanWorkspace } from "@/components/portal/loan-workspace";
import { prisma } from "@/lib/prisma";

export default async function CustomerLoansPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER" || !user.customer) redirect("/login");

  const [accounts, loans] = await Promise.all([
    prisma.account.findMany({
      where: { customerId: user.customer.id, status: "ACTIVE" },
      select: { id: true, number: true, product: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.loan.findMany({
      where: { customerId: user.customer.id },
      include: { account: { select: { number: true } }, repayments: { orderBy: { dueDate: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Loans</h1>
      <p className="mt-2 text-slate-600">Loan applications and repayment schedules are illustrative and do not move funds.</p>
      <div className="mt-6">
        <LoanWorkspace
          accounts={accounts}
          loans={loans.map((loan) => ({
            ...loan,
            repayments: loan.repayments.map((repayment) => ({
              ...repayment,
              dueDate: repayment.dueDate.toISOString(),
              paidAt: repayment.paidAt?.toISOString() ?? null,
            })),
          }))}
        />
      </div>
    </section>
  );
}
