import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function CustomerProfilePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      status: true,
      role: true,
      email: true,
      phone: true,
      customer: {
        select: {
          fullName: true,
          dateOfBirth: true,
          address: true,
          kycStatus: true,
          kycDecisionReason: true,
        },
      },
    },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER" || !user.customer) redirect("/login");

  const fields = [
    ["Name", user.customer.fullName],
    ["Email", user.email],
    ["Phone", user.phone],
    ["Date of birth", user.customer.dateOfBirth.toLocaleDateString()],
    ["Address", user.customer.address],
    ["Demo identity review", user.customer.kycStatus.toLowerCase()],
  ];
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Profile</h1>
      <p className="mt-2 text-slate-600">These are fictional profile details for the demonstration. Profile edits are not available.</p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <dt className="text-sm text-slate-500">{label}</dt>
            <dd className="mt-1 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {user.customer.kycDecisionReason && (
        <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">Identity-review note: {user.customer.kycDecisionReason}</p>
      )}
    </section>
  );
}
