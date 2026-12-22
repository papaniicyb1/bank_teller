import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const actionSchema = z.object({
  action: z.enum(["FREEZE", "UNFREEZE", "SET_LIMIT"]),
  limitPese: z.number().int().min(0).max(5_000_000).optional(),
}).refine((value) => value.action !== "SET_LIMIT" || value.limitPese !== undefined);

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
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid card action and limit." }, { status: 400 });
  const { id } = await params;

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const card = await transaction.card.findFirst({
        where: { id, account: { customerId: user.customer!.id } },
        select: { id: true, status: true },
      });
      if (!card) return "NOT_FOUND" as const;

      let status = card.status;
      let limitPese: number | undefined;
      if (parsed.data.action === "FREEZE" && card.status === "ACTIVE") status = "FROZEN";
      else if (parsed.data.action === "UNFREEZE" && card.status === "FROZEN") status = "ACTIVE";
      else if (parsed.data.action === "SET_LIMIT" && card.status === "ACTIVE" && parsed.data.limitPese !== undefined) {
        limitPese = parsed.data.limitPese;
      } else {
        return "INVALID_STATE" as const;
      }

      await transaction.card.update({
        where: { id },
        data: { status, ...(limitPese !== undefined ? { limitPese } : {}) },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: `CARD_${parsed.data.action}`,
          target: `Card:${id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      return "UPDATED" as const;
    });

    if (result === "NOT_FOUND") return NextResponse.json({ error: "Card not found." }, { status: 404 });
    if (result === "INVALID_STATE") return NextResponse.json({ error: "That action is not available for the card's current status." }, { status: 409 });
    return NextResponse.json({ status: "UPDATED" });
  } catch (error) {
    console.error("Card update failed", error);
    return NextResponse.json({ error: "The card could not be updated." }, { status: 500 });
  }
}
