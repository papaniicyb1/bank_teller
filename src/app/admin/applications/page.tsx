import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ApplicationQueue } from "@/components/admin/application-queue";

const reviewRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function ApplicationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!reviewRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const applications = await prisma.accountApplication.findMany({
    where: {
      status: { in: ["PENDING", "QUERY"] },
      ...(user.role === "SUPER_ADMIN" ? {} : { branchId: user.staff?.branchId }),
    },
    include: {
      customer: {
        select: {
          fullName: true,
          kycStatus: true,
          user: { select: { email: true, phone: true } },
        },
      },
      product: { select: { name: true, type: true } },
      branch: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Account applications</h1>
      <p className="mt-2 text-sm text-zinc-600">Review identity status and account details. Approval creates an empty simulated account and ledger.</p>
      <div className="mt-6">
        <ApplicationQueue applications={applications.map((application) => ({
          id: application.id,
          reference: application.reference,
          status: application.status,
          product: application.product.name,
          productType: application.product.type,
          branch: application.branch.name,
          customerName: application.customer.fullName,
          email: application.customer.user.email,
          phone: application.customer.user.phone,
          kycStatus: application.customer.kycStatus,
          customerResponse: application.customerResponse,
          reviewNote: application.reviewNote,
          createdAt: application.createdAt.toLocaleString(),
        }))} />
      </div>
    </section>
  );
}
