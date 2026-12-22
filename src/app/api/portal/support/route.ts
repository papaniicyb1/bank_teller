import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const ticketSchema = z.object({
  subject: z.string().trim().min(5).max(120),
  message: z.string().trim().min(10).max(2000),
});

async function getActiveCustomer(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { status: true, role: true, customer: { select: { id: true } } },
  });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getActiveCustomer(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }

  const tickets = await prisma.ticket.findMany({
    where: { customerId: user.customer.id },
    include: {
      messages: {
        include: { author: { select: { email: true, role: true } } },
        orderBy: { createdAt: "asc" },
        take: 30,
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  return NextResponse.json(tickets.map((ticket) => ({
    id: ticket.id,
    subject: ticket.subject,
    status: ticket.status,
    updatedAt: ticket.updatedAt,
    messages: ticket.messages.map((message) => ({
      id: message.id,
      body: message.body,
      author: message.author.role === "CUSTOMER" ? "You" : "Support",
      createdAt: message.createdAt,
    })),
  })));
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getActiveCustomer(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = ticketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Add a subject and a message of at least 10 characters." }, { status: 400 });
  }

  try {
    const ticket = await prisma.ticket.create({
      data: {
        customerId: user.customer.id,
        subject: parsed.data.subject,
        messages: {
          create: {
            author: { connect: { id: session.user.id } },
            body: parsed.data.message,
          },
        },
      },
      select: { id: true, status: true, createdAt: true },
    });
    return NextResponse.json(ticket, { status: 201 });
  } catch (error) {
    console.error("Support ticket creation failed", error);
    return NextResponse.json({ error: "The support request could not be created." }, { status: 500 });
  }
}
