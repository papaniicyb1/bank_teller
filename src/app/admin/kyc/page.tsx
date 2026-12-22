import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { KycWorkspace } from "@/components/admin/kyc-workspace";

const reviewRoles: UserRole[] = ["COMPLIANCE_OFFICER", "SUPER_ADMIN"];

export default async function KycPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!reviewRoles.includes(user.role)) redirect("/admin");

  const customers = await prisma.customer.findMany({
    where: {
      kycStatus: { in: ["PENDING", "QUERY"] },
      ...(user.customer ? { id: { not: user.customer.id } } : {}),
    },
    include: { user: { select: { email: true, phone: true } } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Identity review</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Review fictional profile details only. This prototype does not collect identity documents.
      </p>
      <div className="mt-6">
        <KycWorkspace
          customers={customers.map((customer) => ({
            id: customer.id,
            fullName: customer.fullName,
            email: customer.user.email,
            phone: customer.user.phone,
            dateOfBirth: customer.dateOfBirth.toLocaleDateString(),
            address: customer.address,
            status: customer.kycStatus,
          }))}
        />
      </div>
    </section>
  );
}
