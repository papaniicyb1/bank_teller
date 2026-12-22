import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { CardWorkspace } from "@/components/portal/card-workspace";
import { prisma } from "@/lib/prisma";

export default async function CustomerCardsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { status: true, role: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER" || !user.customer) redirect("/login");

  const [accounts, cards] = await Promise.all([
    prisma.account.findMany({
      where: { customerId: user.customer.id, status: "ACTIVE" },
      select: { id: true, number: true, product: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.card.findMany({
      where: { account: { customerId: user.customer.id } },
      include: { account: { select: { number: true, product: { select: { name: true } } } } },
      orderBy: { id: "desc" },
    }),
  ]);
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Cards</h1>
      <p className="mt-2 text-slate-600">Card controls are simulated; no real card credentials or payments are processed.</p>
      <div className="mt-6">
        <CardWorkspace accounts={accounts} cards={cards} />
      </div>
    </section>
  );
}
