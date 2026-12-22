import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AuditLogTable } from "@/components/admin/audit-log-table";

const auditRoles: UserRole[] = ["COMPLIANCE_OFFICER", "SUPER_ADMIN"];

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!auditRoles.includes(user.role)) redirect("/admin");

  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100);
  const [logs, authAttempts] = await Promise.all([
    prisma.auditLog.findMany({
      where: query
        ? {
            OR: [
              { action: { contains: query, mode: "insensitive" } },
              { target: { contains: query, mode: "insensitive" } },
              { actor: { email: { contains: query, mode: "insensitive" } } },
            ],
          }
        : undefined,
      include: { actor: { select: { email: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.authAttempt.findMany({
      where: query
        ? {
            OR: [
              { outcome: { contains: query.replace(/^LOGIN_/i, ""), mode: "insensitive" } },
              { identityHash: { startsWith: query, mode: "insensitive" } },
              { ipHash: { startsWith: query, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  const auditRows = [
    ...logs.map((log) => ({
      id: log.id,
      actor: log.actor.email,
      role: log.actor.role,
      action: log.action,
      target: log.target,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt,
    })),
    ...authAttempts.map((attempt) => ({
      id: `auth-${attempt.id}`,
      actor: `Identity fingerprint ${attempt.identityHash.slice(0, 12)}`,
      role: "AUTHENTICATION",
      action: `LOGIN_${attempt.outcome}`,
      target: `Identity fingerprint ${attempt.identityHash.slice(0, 12)}`,
      ipAddress: attempt.ipHash
        ? `IP fingerprint ${attempt.ipHash.slice(0, 12)}`
        : "IP not recorded",
      createdAt: attempt.createdAt,
    })),
  ]
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, 100);

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Audit log</h1>
      <p className="mt-2 text-sm text-zinc-600">Read-only record of administrative actions and pseudonymized sign-in failures.</p>
      <div className="mt-6">
        <AuditLogTable
          query={query ?? ""}
          logs={auditRows.map((log) => ({
            ...log,
            createdAt: log.createdAt.toLocaleString(),
          }))}
        />
      </div>
    </section>
  );
}
