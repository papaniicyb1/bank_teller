import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { NotificationWorkspace } from "@/components/portal/notification-workspace";
import { prisma } from "@/lib/prisma";

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") redirect("/login");

  const [notifications, preferences] = await Promise.all([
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

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Notifications</h1>
      <p className="mt-2 text-slate-600">Review in-app activity and choose what the demo records for your profile.</p>
      <div className="mt-6">
        <NotificationWorkspace
          initialPreferences={preferences ?? { account: true, transaction: true, service: true, marketing: false }}
          notifications={notifications.map((notification) => ({
            ...notification,
            readAt: notification.readAt?.toISOString() ?? null,
            createdAt: notification.createdAt.toISOString(),
          }))}
        />
      </div>
    </section>
  );
}
