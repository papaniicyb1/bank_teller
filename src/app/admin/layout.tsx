import Link from "next/link";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { SessionIdleTimeout } from "@/components/auth/session-idle-timeout";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { prisma } from "@/lib/prisma";

const staffRoles: UserRole[] = [
  "TELLER",
  "CUSTOMER_SERVICE",
  "LOAN_OFFICER",
  "BRANCH_MANAGER",
  "COMPLIANCE_OFFICER",
  "SUPER_ADMIN",
];
const approvalRoles: UserRole[] = ["CUSTOMER_SERVICE", "BRANCH_MANAGER", "SUPER_ADMIN"];
const checkerRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];
const auditRoles: UserRole[] = ["COMPLIANCE_OFFICER", "SUPER_ADMIN"];
const kycRoles: UserRole[] = ["COMPLIANCE_OFFICER", "SUPER_ADMIN"];
const ticketRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];
const applicationRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];
const cardRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];
const loanRoles: UserRole[] = ["LOAN_OFFICER", "BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!staffRoles.includes(user.role)) redirect("/portal");
  let pendingApprovals: number | null = null;
  if (checkerRoles.includes(user.role)) {
    if (user.role === "SUPER_ADMIN") {
      pendingApprovals = await prisma.approval.count({ where: { status: "PENDING" } });
    } else if (user.staff) {
      const accounts = await prisma.account.findMany({
        where: { branchId: user.staff.branchId },
        select: { id: true },
      });
      pendingApprovals = await prisma.approval.count({
        where: { status: "PENDING", targetId: { in: accounts.map((account) => account.id) } },
      });
    }
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-950">
      <aside className="fixed inset-y-0 left-0 hidden w-60 bg-zinc-950 p-6 text-white md:block">
        <Link href="/" className="font-bold">Bank administration</Link>
        <nav className="mt-8 space-y-2 text-sm">
          <Link className="block rounded-md bg-white/10 px-3 py-2" href="/admin">Dashboard</Link>
          <Link className="block px-3 py-2" href="/admin/customers">Customers</Link>
          <Link className="block px-3 py-2" href="/admin/accounts">Accounts</Link>
          <Link className="block px-3 py-2" href="/admin/accounts">Accounts</Link>
          {user.role === "TELLER" && user.staff && (
            <Link className="block px-3 py-2" href="/admin/teller">Teller desk</Link>
          )}
          {approvalRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/approvals">Approvals</Link>}
          {["BRANCH_MANAGER", "COMPLIANCE_OFFICER", "SUPER_ADMIN"].includes(user.role) && (
            <Link className="block px-3 py-2" href="/admin/transactions">Transactions</Link>
          )}
          {["BRANCH_MANAGER", "SUPER_ADMIN"].includes(user.role) && (
            <Link className="block px-3 py-2" href="/admin/reports">Reports</Link>
          )}
          {applicationRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/applications">Applications</Link>}
          {cardRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/cards">Card requests</Link>}
          {loanRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/loans">Loans</Link>}
          {user.role === "SUPER_ADMIN" && <Link className="block px-3 py-2" href="/admin/staff">Staff and roles</Link>}
          {user.role === "SUPER_ADMIN" && <Link className="block px-3 py-2" href="/admin/products">Products</Link>}
          {user.role === "SUPER_ADMIN" && <Link className="block px-3 py-2" href="/admin/branches">Branches</Link>}
          {kycRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/kyc">Identity review</Link>}
          {ticketRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/tickets">Support tickets</Link>}
          {auditRoles.includes(user.role) && <Link className="block px-3 py-2" href="/admin/audit">Audit log</Link>}
          <Link className="block px-3 py-2" href="/admin/security">Security</Link>
        </nav>
      </aside>
      <main className="md:ml-60">
        <SessionIdleTimeout signInPath="/admin/login?sessionExpired=1" />
        <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4">
          <div>
            <span className="font-semibold">Operations</span>
            <span className="ml-3 text-sm text-zinc-500">{user.role.replaceAll("_", " ")}</span>
          </div>
          <div className="flex items-center gap-4">
            {pendingApprovals !== null && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                {pendingApprovals} pending
              </span>
            )}
            <SignOutButton />
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
