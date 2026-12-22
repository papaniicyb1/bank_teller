import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { LedgerOperationError, postDeposit, postWithdrawal } from "@/server/services/ledger";

const requestSchema = z.object({
  accountNumber: z.string().regex(/^\d{6,20}$/),
  amount: z.string().max(24),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ operation: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "TELLER" || !user.staff) {
    return NextResponse.json({ error: "Teller access is required." }, { status: 403 });
  }

  const { operation } = await params;
  if (operation !== "deposit" && operation !== "withdrawal") {
    return NextResponse.json({ error: "This teller operation is not supported." }, { status: 404 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the account and transaction details." }, { status: 400 });
  }

  const account = await prisma.account.findFirst({
    where: {
      number: parsed.data.accountNumber,
      branchId: user.staff.branchId,
    },
    select: { id: true },
  });
  if (!account) {
    return NextResponse.json({ error: "The account could not be found at this branch." }, { status: 404 });
  }

  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
    if (amountMinorUnits === 0) {
      return NextResponse.json({ error: "Amount must be greater than zero." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }

  try {
    const operationInput = {
      accountNumber: parsed.data.accountNumber,
      amountMinorUnits,
      initiatedBy: session.user.id,
      idempotencyKey: parsed.data.idempotencyKey,
      branchId: user.staff.branchId,
    };
    const transaction =
      operation === "deposit"
        ? await postDeposit(operationInput)
        : await postWithdrawal(operationInput);

    return NextResponse.json({
      reference: transaction.reference,
      amountMinorUnits: transaction.amount,
      status: transaction.status,
    });
  } catch (error) {
    if (error instanceof LedgerOperationError) {
      const status = error.code === "ACCOUNT_NOT_FOUND" ? 404 : 409;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("Teller transaction failed", error);
    return NextResponse.json({ error: "The teller transaction could not be completed." }, { status: 500 });
  }
}
