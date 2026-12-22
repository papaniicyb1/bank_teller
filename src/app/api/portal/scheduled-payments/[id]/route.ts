import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { scheduledPaymentActionSchema } from "@/lib/scheduled-payment-validation";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = scheduledPaymentActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose pause, resume or cancel." }, { status: 400 });
  const { id } = await params;
  const schedule = await prisma.scheduledPayment.findFirst({
    where: { id, customerId: user.customer.id },
    select: { id: true, status: true, nextRunAt: true },
  });
  if (!schedule) return NextResponse.json({ error: "Scheduled payment not found." }, { status: 404 });

  const currentDate = new Date();
  const nextStatus = parsed.data.action === "PAUSE"
    ? "PAUSED"
    : parsed.data.action === "RESUME"
      ? "ACTIVE"
      : "CANCELLED";
  const allowedStatuses = parsed.data.action === "PAUSE"
    ? ["ACTIVE"]
    : parsed.data.action === "RESUME"
      ? ["PAUSED"]
      : ["ACTIVE", "PAUSED"];
  if (parsed.data.action === "RESUME" && schedule.nextRunAt <= currentDate) {
    return NextResponse.json({ error: "This scheduled date has passed; create a new schedule instead." }, { status: 409 });
  }
  if (!allowedStatuses.includes(schedule.status)) {
    return NextResponse.json({ error: "This scheduled payment can no longer be changed." }, { status: 409 });
  }

  try {
    const changed = await prisma.scheduledPayment.updateMany({
      where: { id, customerId: user.customer.id, status: schedule.status },
      data: { status: nextStatus },
    });
    if (changed.count !== 1) return NextResponse.json({ error: "The schedule changed; refresh and try again." }, { status: 409 });
    return NextResponse.json({ id, status: nextStatus });
  } catch (error) {
    console.error("Scheduled payment update failed", error);
    return NextResponse.json({ error: "The schedule could not be updated." }, { status: 500 });
  }
}
