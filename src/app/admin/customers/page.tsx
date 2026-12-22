import Link from "next/link";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const allowedRoles: UserRole[] = ["TELLER", "CUSTOMER_SERVICE", "SUPER_ADMIN"];

export default async function AdminCustomersPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE" || !allowedRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const customers = await prisma.customer.findMany({
    where:
      user.role === "SUPER_ADMIN"
        ? undefined
        : { accounts: { some: { branchId: user.staff?.branchId } } },
    include: {
      user: { select: { email: true, phone: true } },
      accounts: {
        select: { id: true, number: true, status: true, product: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { fullName: "asc" },
    take: 200,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Customers</h1>
      <p className="mt-2 text-sm text-zinc-600">Demo customer profiles and linked accounts for your permitted branch.</p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        {customers.length ? (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Identity review</th>
                <th className="px-4 py-3">Accounts</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id} className="border-b border-zinc-100 last:border-0">
                  <td className="px-4 py-3">
                    <Link className="font-semibold text-emerald-800 underline" href={`/admin/customers/${customer.id}`}>
                      {customer.fullName}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{customer.user.email}<br /><span className="text-zinc-500">{customer.user.phone}</span></td>
                  <td className="px-4 py-3">{customer.kycStatus.toLowerCase()}</td>
                  <td className="px-4 py-3">{customer.accounts.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-5 text-sm text-zinc-600">No permitted demo customers were found.</p>
        )}
      </div>
    </section>
  );
}
