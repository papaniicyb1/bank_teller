import { auth } from "@/auth";
import { BillPaymentWorkspace } from "@/components/portal/bill-payment-workspace";
import { prisma } from "@/lib/prisma";

export default async function CustomerPaymentsPage() {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({
        where: { userId: session.user.id },
        select: { id: true },
      })
    : null;
  const accounts = customer
    ? await prisma.account.findMany({
        where: { customerId: customer.id, status: "ACTIVE" },
        select: { number: true, product: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const payments = customer
    ? await prisma.billPayment.findMany({
        where: { customerId: customer.id },
        include: {
          account: { select: { number: true } },
          transaction: { select: { reference: true, amount: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      })
    : [];

  return (
    <section className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Bills and airtime</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          This demo records simulated bill payments in its internal ledger. It does not contact utilities,
          mobile networks or other billers, and does not settle a real bill.
        </p>
      </div>
      <BillPaymentWorkspace
        accountNumbers={accounts.map((account) => ({
          number: account.number,
          product: account.product.name,
        }))}
        payments={payments.map((payment) => ({
          id: payment.id,
          type: payment.type,
          accountReference: payment.accountReference,
          accountNumber: payment.account.number,
          reference: payment.transaction.reference,
          amountMinorUnits: payment.transaction.amount,
          status: payment.transaction.status,
          createdAt: payment.createdAt.toISOString(),
        }))}
      />
    </section>
  );
}
