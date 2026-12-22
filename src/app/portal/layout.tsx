import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { SessionIdleTimeout } from "@/components/auth/session-idle-timeout";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") redirect("/login");
  if (user.role !== "CUSTOMER") redirect("/admin");

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-6 md:block print:hidden">
        <Link href="/" className="font-bold text-emerald-700">{siteConfig.brand}</Link>
        <nav className="mt-8 space-y-2 text-sm">
          <Link className="block rounded-md bg-emerald-50 px-3 py-2 font-semibold text-emerald-800" href="/portal">Dashboard</Link>
          <Link className="block px-3 py-2" href="/portal/accounts">Accounts</Link>
          <Link className="block px-3 py-2" href="/portal/transfer">Transfer</Link>
          <Link className="block px-3 py-2" href="/portal/beneficiaries">Beneficiaries</Link>
          <Link className="block px-3 py-2" href="/portal/statements">Statements</Link>
          <Link className="block px-3 py-2" href="/portal/payments">Bills and airtime</Link>
          <Link className="block px-3 py-2" href="/portal/scheduled">Scheduled payments</Link>
          <Link className="block px-3 py-2" href="/portal/transactions">Transactions</Link>
          <Link className="block px-3 py-2" href="/portal/cards">Cards</Link>
          <Link className="block px-3 py-2" href="/portal/loans">Loans</Link>
          <Link className="block px-3 py-2" href="/portal/goals">Savings goals</Link>
          <Link className="block px-3 py-2" href="/portal/notifications">Notifications</Link>
          <Link className="block px-3 py-2" href="/portal/support">Support</Link>
          <Link className="block px-3 py-2" href="/portal/profile">Profile</Link>
          <Link className="block px-3 py-2" href="/portal/security">Security</Link>
        </nav>
      </aside>
      <main className="md:ml-64 print:ml-0">
        <SessionIdleTimeout signInPath="/login?sessionExpired=1" />
        <header className="border-b border-slate-200 bg-white px-6 py-4 print:hidden">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Customer portal</span>
            <div className="flex items-center gap-4">
              <span className="hidden text-sm text-slate-600 sm:inline">{session.user.name ?? session.user.email}</span>
              <SignOutButton />
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
