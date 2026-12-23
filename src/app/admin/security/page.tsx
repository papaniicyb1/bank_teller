import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginHistoryList } from "@/components/auth/login-history-list";
import { RecoveryCodeManager } from "@/components/auth/recovery-code-manager";
import { prisma } from "@/lib/prisma";

export default async function StaffSecurityPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/admin/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, otpEnabled: true },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (user.role === "CUSTOMER") redirect("/portal/security");

  const [activeRecoveryCodes, signIns] = await Promise.all([
    prisma.recoveryCode.count({
      where: { userId: session.user.id, usedAt: null, revokedAt: null },
    }),
    prisma.loginHistory.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, deviceLabel: true, createdAt: true },
    }),
  ]);

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Staff security</h1>
      <p className="mt-2 text-slate-600">Manage recovery codes and review recent sign-ins for your own staff account.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Authenticator</h2>
          <p className="mt-2 text-sm text-slate-600">
            {user.otpEnabled ? "A six-digit authenticator is enabled." : "No authenticator is enabled."}
          </p>
        </article>
        <RecoveryCodeManager initialRemaining={activeRecoveryCodes} />
      </div>
      <LoginHistoryList entries={signIns} />
    </section>
  );
}
