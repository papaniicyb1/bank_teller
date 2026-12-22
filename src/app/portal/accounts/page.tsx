import { auth } from "@/auth";
import { AccountApplicationWorkspace } from "@/components/portal/account-application-workspace";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

export default async function CustomerAccountsPage() {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({
        where: { userId: session.user.id },
        select: { id: true, kycStatus: true },
      })
    : null;

  const [accounts, products, branches, applications] = customer
    ? await Promise.all([
        prisma.account.findMany({
          where: { customerId: customer.id },
          include: { product: true, branch: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.accountProduct.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, type: true },
        }),
        prisma.branch.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
        prisma.accountApplication.findMany({
          where: { customerId: customer.id },
          include: {
            product: { select: { name: true, type: true } },
            branch: { select: { name: true } },
            account: { select: { number: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
      ])
    : [[], [], [], []];

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Your accounts</h1>
      <p className="mt-2 text-slate-600">Balances are simulated and stored as integer minor units.</p>
      <div className="mt-6 space-y-4">
        {accounts.map((account) => (
          <Link key={account.id} href={`/portal/accounts/${account.id}`} className="block rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-300">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-bold">{account.product.name}</h2>
                <p className="mt-1 font-mono text-sm text-slate-600">{account.number}</p>
                <p className="mt-1 text-xs text-slate-500">{account.branch.name} · {account.status.toLowerCase()}</p>
              </div>
              <p className="text-xl font-bold">{formatMinorUnits(account.balance)}</p>
            </div>
          </Link>
        ))}
        {accounts.length === 0 && (
          <p className="rounded-xl bg-white p-5 text-sm leading-6 text-slate-600">
            No demo accounts are linked to your profile yet. You can apply for one below after identity review.
          </p>
        )}
      </div>
      {customer && (
        <div className="mt-8">
          <AccountApplicationWorkspace
            products={products}
            branches={branches}
            kycStatus={customer.kycStatus}
            applications={applications.map((application) => ({
              id: application.id,
              reference: application.reference,
              status: application.status,
              customerResponse: application.customerResponse,
              reviewNote: application.reviewNote,
              createdAt: application.createdAt.toLocaleString(),
              product: application.product,
              branch: application.branch,
              account: application.account,
            }))}
          />
        </div>
      )}
    </section>
  );
}
