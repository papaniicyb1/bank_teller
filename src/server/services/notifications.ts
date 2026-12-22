import { NotificationCategory, Prisma } from "@prisma/client";

type NotificationTransaction = Pick<
  Prisma.TransactionClient,
  "notification" | "notificationPreference"
>;

const preferenceField: Record<NotificationCategory, "account" | "transaction" | "service" | "marketing"> = {
  ACCOUNT: "account",
  TRANSACTION: "transaction",
  SERVICE: "service",
  MARKETING: "marketing",
};

export async function createUserNotification(
  transaction: NotificationTransaction,
  input: { userId: string; category: NotificationCategory; message: string },
) {
  const preferences = await transaction.notificationPreference.findUnique({
    where: { userId: input.userId },
    select: { account: true, transaction: true, service: true, marketing: true },
  });
  if (preferences && !preferences[preferenceField[input.category]]) return;

  await transaction.notification.create({
    data: {
      userId: input.userId,
      category: input.category,
      message: input.message,
    },
  });
}
