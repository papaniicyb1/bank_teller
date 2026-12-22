import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function CustomerSecurityPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, otpEnabled: true, authVersion: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") redirect("/login");

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Security</h1>
      <p className="mt-2 text-slate-600">Review the protections currently enabled for this demo account.</p>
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
      </div>
      <p className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
        Active-device history is not recorded in this demo. Signing out or changing the password invalidates the current session version.
      </p>
    </section>
  );
}
