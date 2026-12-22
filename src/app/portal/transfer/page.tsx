import { auth } from "@/auth";
import { TransferForm } from "@/components/portal/transfer-form";
import { prisma } from "@/lib/prisma";

export default async function CustomerTransferPage() {
  const session = await auth();
  const accounts = session?.user
    ? await prisma.account.findMany({
        where: { customer: { userId: session.user.id }, status: "ACTIVE" },
        select: { number: true },
        orderBy: { number: "asc" },
      })
    : [];
  const beneficiaries = session?.user
    ? await prisma.beneficiary.findMany({
        where: { customer: { userId: session.user.id } },
        select: { name: true, bank: true, accountNumber: true },
        orderBy: { name: "asc" },
      })
    : [];

  return (
    <section className="max-w-3xl p-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Simulated money only</p>
      <h1 className="mt-2 text-3xl font-bold">Transfer</h1>
      <p className="mt-2 text-slate-600">Same-bank demo transfers require a current authenticator code.</p>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <TransferForm
          accountNumbers={accounts.map((account) => account.number)}
          beneficiaries={beneficiaries}
        />
      </div>
    </section>
  );
}
