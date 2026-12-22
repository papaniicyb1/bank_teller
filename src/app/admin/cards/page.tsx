import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { CardQueue } from "@/components/admin/card-queue";
import { prisma } from "@/lib/prisma";

const reviewRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

export default async function AdminCardsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!reviewRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const requests = await prisma.card.findMany({
    where: {
      status: "REQUESTED",
      ...(user.role === "SUPER_ADMIN" ? {} : { account: { branchId: user.staff?.branchId } }),
    },
    include: {
      account: {
        select: {
          number: true,
          branch: { select: { name: true } },
          customer: { select: { fullName: true, user: { select: { email: true } } } },
        },
      },
    },
    orderBy: { id: "asc" },
    take: 100,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Card requests</h1>
      <p className="mt-2 text-sm text-zinc-600">Issuing creates only a simulated card record and masked last four digits.</p>
      <div className="mt-6"><CardQueue requests={requests} /></div>
    </section>
  );
}
