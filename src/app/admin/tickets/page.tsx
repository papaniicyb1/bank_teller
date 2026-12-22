import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SupportQueue } from "@/components/admin/support-queue";

const serviceRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

export default async function SupportTicketsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!serviceRoles.includes(user.role)) redirect("/admin");

  const tickets = await prisma.ticket.findMany({
    include: {
      customer: { select: { fullName: true, user: { select: { email: true } } } },
      assignee: { select: { email: true } },
      messages: {
        include: { author: { select: { email: true, role: true } } },
        orderBy: { createdAt: "asc" },
        take: 30,
      },
    },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 100,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Support tickets</h1>
      <p className="mt-2 text-sm text-zinc-600">Reply to customer requests and update their status.</p>
      <div className="mt-6">
        <SupportQueue tickets={tickets.map((ticket) => ({
          id: ticket.id,
          subject: ticket.subject,
          status: ticket.status,
          customerName: ticket.customer.fullName,
          customerEmail: ticket.customer.user.email,
          assignee: ticket.assignee?.email ?? null,
          updatedAt: ticket.updatedAt.toLocaleString(),
          messages: ticket.messages.map((message) => ({
            id: message.id,
            body: message.body,
            author: message.author.role === "CUSTOMER" ? ticket.customer.fullName : "Support",
            createdAt: message.createdAt.toLocaleString(),
          })),
        }))} />
      </div>
    </section>
  );
}
