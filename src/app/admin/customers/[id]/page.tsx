import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const allowedRoles: UserRole[] = ["TELLER", "CUSTOMER_SERVICE", "SUPER_ADMIN"];

export default async function AdminCustomerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE" || !allowedRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const { id } = await params;
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      user: { select: { email: true, phone: true } },
      accounts: {
        include: { product: { select: { name: true } }, branch: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      applications: {
        include: { product: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      loans: { orderBy: { createdAt: "desc" } },
      tickets: { orderBy: { createdAt: "desc" } },
    },
  });
  if (
    !customer ||
    (user.role !== "SUPER_ADMIN" &&
      !customer.accounts.some((account) => account.branchId === user.staff?.branchId))
  ) {
    redirect("/admin/customers");
  }

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">{customer.fullName}</h1>
      <p className="mt-2 text-sm text-zinc-600">{customer.user.email} · {customer.user.phone}</p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-4"><dt className="text-sm text-zinc-500">Identity review</dt><dd className="mt-1 font-medium">{customer.kycStatus.toLowerCase()}</dd></div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4"><dt className="text-sm text-zinc-500">Address</dt><dd className="mt-1 font-medium">{customer.address}</dd></div>
      </dl>

      <h2 className="mt-8 text-xl font-bold">Accounts</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {customer.accounts.map((account) => (
          <article key={account.id} className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="font-semibold">{account.product.name}</p>
            <p className="mt-1 font-mono text-sm text-zinc-600">{account.number}</p>
            <p className="mt-2 text-sm text-zinc-600">{account.branch.name} · {account.status.toLowerCase()}</p>
            <p className="mt-3 text-lg font-bold">{formatMinorUnits(account.balance)}</p>
          </article>
        ))}
        {customer.accounts.length === 0 && <p className="text-sm text-zinc-600">No linked demo accounts.</p>}
      </div>

      <h2 className="mt-8 text-xl font-bold">Applications and activity</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <article className="rounded-xl border border-zinc-200 bg-white p-4">
          <h3 className="font-semibold">Applications</h3>
          <p className="mt-2 text-sm text-zinc-600">{customer.applications.length} recorded</p>
        </article>
        <article className="rounded-xl border border-zinc-200 bg-white p-4">
          <h3 className="font-semibold">Loans</h3>
          <p className="mt-2 text-sm text-zinc-600">{customer.loans.length} recorded</p>
        </article>
        <article className="rounded-xl border border-zinc-200 bg-white p-4">
          <h3 className="font-semibold">Support tickets</h3>
          <p className="mt-2 text-sm text-zinc-600">{customer.tickets.length} recorded</p>
        </article>
      </div>
    </section>
  );
}
