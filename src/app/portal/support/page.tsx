import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CustomerSupport } from "@/components/portal/customer-support";

export default async function SupportPage() {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({ where: { userId: session.user.id }, select: { id: true } })
    : null;
  const tickets = customer
    ? await prisma.ticket.findMany({
        where: { customerId: customer.id },
        include: {
          messages: {
            include: { author: { select: { email: true, role: true } } },
            orderBy: { createdAt: "asc" },
            take: 30,
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 50,
      })
    : [];

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Support</h1>
      <p className="mt-2 text-sm text-slate-600">Use fictional details only. Do not send passwords, one-time codes, or real account information.</p>
      <div className="mt-6">
        <CustomerSupport tickets={tickets.map((ticket) => ({
          id: ticket.id,
          subject: ticket.subject,
          status: ticket.status,
          updatedAt: ticket.updatedAt.toLocaleString(),
          messages: ticket.messages.map((message) => ({
            id: message.id,
            body: message.body,
            author: message.author.role === "CUSTOMER" ? "You" : "Support",
            createdAt: message.createdAt.toLocaleString(),
          })),
        }))} />
      </div>
    </section>
  );
}
