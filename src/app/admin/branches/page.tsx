import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BranchWorkspace } from "@/components/admin/branch-workspace";
import { prisma } from "@/lib/prisma";

export default async function AdminBranchesPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "SUPER_ADMIN") redirect("/admin");

  const branches = await prisma.branch.findMany({
    include: { _count: { select: { staff: true, accounts: true } } },
    orderBy: { name: "asc" },
  });
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Branches</h1>
      <p className="mt-2 text-sm text-zinc-600">Manage fictional branch records used by staff and account workflows.</p>
      <div className="mt-6">
        <BranchWorkspace branches={branches} />
      </div>
    </section>
  );
}
