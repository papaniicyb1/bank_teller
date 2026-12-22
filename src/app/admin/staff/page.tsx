import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { StaffWorkspace } from "@/components/admin/staff-workspace";
import { prisma } from "@/lib/prisma";

export default async function StaffPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (user.role !== "SUPER_ADMIN") redirect("/admin");

  const [staff, branches] = await Promise.all([
    prisma.staff.findMany({
      include: {
        user: { select: { email: true, phone: true, role: true, status: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { staffNumber: "asc" },
      take: 200,
    }),
    prisma.branch.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Staff and roles</h1>
      <p className="mt-2 text-sm text-zinc-600">Invite branch staff, assign roles, move branches and disable access. Super-admin identities are protected from edits here.</p>
      <div className="mt-6">
        <StaffWorkspace
          staff={staff.map((member) => ({
            id: member.id,
            staffNumber: member.staffNumber,
            branchId: member.branchId,
            user: member.user,
          }))}
          branches={branches}
        />
      </div>
    </section>
  );
}
