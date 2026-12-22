import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { TellerOperationForm } from "@/components/admin/teller-operation-form";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export default async function TellerDeskPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (user.role !== "TELLER" || !user.staff) redirect("/admin");

  const { account: accountNumber } = await searchParams;
  const account = accountNumber && /^\d{6,20}$/.test(accountNumber)
    ? await prisma.account.findUnique({
      where: { number: accountNumber, branchId: user.staff.branchId },
        include: { customer: true, product: true },
      })
    : null;

  return (
    <section className="max-w-3xl p-6">
      <h1 className="text-3xl font-bold">Teller desk</h1>
      <p className="mt-2 text-slate-600">Search by demo account number to record a simulated deposit or withdrawal.</p>
      <form className="mt-6 flex gap-2" action="/admin/teller" method="get">
        <label className="sr-only" htmlFor="account-number">Account number</label>
        <input id="account-number" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5" name="account" placeholder="Account number" inputMode="numeric" pattern="[0-9]{6,20}" required />
        <button className="rounded-lg bg-zinc-900 px-4 py-2.5 font-semibold text-white" type="submit">Find account</button>
      </form>
      {account ? (
        <article className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">{account.status.toLowerCase()}</p>
            <h2 className="mt-1 text-xl font-bold">{account.customer.fullName}</h2>
            <p className="mt-1 font-mono text-sm text-slate-600">{account.number} · {account.product.name}</p>
            <p className="mt-2 font-semibold">{formatMinorUnits(account.balance)}</p>
          </div>
          {account.status === "ACTIVE"
            ? <TellerOperationForm accountNumber={account.number} />
            : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Transactions are disabled for this account.</p>}
        </article>
      ) : accountNumber ? (
        <p className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">No demo account was found with that number.</p>
      ) : (
        <p className="mt-6 rounded-lg bg-white p-4 text-sm text-slate-600">Search to find a customer account.</p>
      )}
    </section>
  );
}
