import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginHistoryList } from "@/components/auth/login-history-list";
import { RecoveryCodeManager } from "@/components/auth/recovery-code-manager";
import { prisma } from "@/lib/prisma";

export default async function CustomerSecurityPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, otpEnabled: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") redirect("/login");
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
      <h1 className="text-3xl font-bold">Security</h1>
      <p className="mt-2 text-slate-600">Review the protections and recent sign-ins for this demo account.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Authenticator</h2>
          <p className="mt-2 text-sm text-slate-600">
            {user.otpEnabled ? "A six-digit authenticator is enabled." : "No authenticator is enabled."}
          </p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Password reset</h2>
          <p className="mt-2 text-sm text-slate-600">Reset requires the authenticator already enrolled on this demo account.</p>
          <Link className="mt-4 inline-block font-semibold text-emerald-800 underline" href="/reset-password">
            Reset password
          </Link>
        </article>
        <RecoveryCodeManager initialRemaining={activeRecoveryCodes} />
      </div>
      <LoginHistoryList entries={signIns} />
    </section>
  );
}
