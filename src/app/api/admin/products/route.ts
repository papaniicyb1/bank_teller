import { AccountType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const productSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(["SAVINGS", "CURRENT", "FIXED_DEPOSIT"]),
  interestRatePercent: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
  fees: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
  minimumBalance: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
});

function rateBasisPoints(value: string): number {
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

async function isSuperAdmin(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true },
  });
  return user?.role === "SUPER_ADMIN" && user.status === "ACTIVE";
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await isSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });
  const products = await prisma.accountProduct.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
  return NextResponse.json(products);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await isSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the product details." }, { status: 400 });

  let fees: number;
  let minimumBalance: number;
  let interestRate: number;
  try {
    fees = parseUsdToMinorUnits(parsed.data.fees);
    minimumBalance = parseUsdToMinorUnits(parsed.data.minimumBalance);
    interestRate = rateBasisPoints(parsed.data.interestRatePercent);
  } catch {
    return NextResponse.json({ error: "Use valid USD amounts and an annual rate with at most two decimals." }, { status: 400 });
  }

  try {
    const product = await prisma.$transaction(async (transaction) => {
      const created = await transaction.accountProduct.create({
        data: {
          name: parsed.data.name,
          type: parsed.data.type as AccountType,
          interestRate,
          fees,
          minimumBalance,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ACCOUNT_PRODUCT_CREATED",
          target: `AccountProduct:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      return created;
    });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "A product with these details already exists." }, { status: 409 });
    }
    console.error("Account product creation failed", error);
    return NextResponse.json({ error: "The account product could not be created." }, { status: 500 });
  }
}
