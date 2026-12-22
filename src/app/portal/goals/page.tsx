import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SavingsGoalWorkspace } from "@/components/portal/savings-goal-workspace";
import { prisma } from "@/lib/prisma";

export default async function SavingsGoalsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER" || !user.customer) redirect("/login");

  const [accounts, goals] = await Promise.all([
    prisma.account.findMany({
      where: { customerId: user.customer.id, status: "ACTIVE" },
      include: { product: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.savingsGoal.findMany({
      where: { customerId: user.customer.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Savings goals</h1>
      <p className="mt-2 text-slate-600">
        Create targets and fund them with simulated ledger transfers from your demo accounts.
      </p>
      <div className="mt-6">
        <SavingsGoalWorkspace
          accounts={accounts.map((account) => ({ number: account.number, product: account.product.name }))}
          goals={goals.map((goal) => ({
            id: goal.id,
            name: goal.name,
            targetAmount: goal.targetAmount,
            currentAmount: goal.currentAmount,
            status: goal.status,
            createdAt: goal.createdAt.toISOString(),
          }))}
        />
      </div>
    </section>
  );
}
