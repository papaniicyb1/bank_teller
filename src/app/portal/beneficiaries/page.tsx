import { auth } from "@/auth";
import { BeneficiaryWorkspace } from "@/components/portal/beneficiary-workspace";
import { prisma } from "@/lib/prisma";

export default async function BeneficiariesPage() {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({
        where: { userId: session.user.id },
        select: { id: true },
      })
    : null;
  const beneficiaries = customer
    ? await prisma.beneficiary.findMany({
        where: { customerId: customer.id },
        select: { id: true, name: true, bank: true, accountNumber: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];

  return (
    <section className="max-w-3xl space-y-4 p-6">
      <h1 className="text-3xl font-bold">Beneficiaries</h1>
      <p className="text-sm leading-6 text-slate-600">
        Save and OTP-verify another active demo account for reference. This does not create external-bank recipients or enable real payments.
      </p>
      <BeneficiaryWorkspace beneficiaries={beneficiaries.map((beneficiary) => ({
        ...beneficiary,
        createdAt: beneficiary.createdAt.toISOString(),
      }))} />
    </section>
  );
}