import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const preferencesSchema = z.object({
  account: z.boolean(),
  transaction: z.boolean(),
  service: z.boolean(),
  marketing: z.boolean(),
});

async function getCustomerUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true },
  });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await getCustomerUser(session.user.id);
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const [notifications, storedPreferences] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, category: true, message: true, readAt: true, createdAt: true },
    }),
    prisma.notificationPreference.findUnique({
      where: { userId: session.user.id },
      select: { account: true, transaction: true, service: true, marketing: true },
    }),
  ]);
  return NextResponse.json({
    notifications,
    preferences: storedPreferences ?? { account: true, transaction: true, service: true, marketing: false },
  });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await getCustomerUser(session.user.id);
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = preferencesSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide all notification preference values." }, { status: 400 });

  try {
    const preferences = await prisma.notificationPreference.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, ...parsed.data },
      update: parsed.data,
      select: { account: true, transaction: true, service: true, marketing: true },
    });
    return NextResponse.json({ preferences });
  } catch (error) {
    console.error("Notification preference update failed", error);
    return NextResponse.json({ error: "Your notification preferences could not be saved." }, { status: 500 });
  }
}
