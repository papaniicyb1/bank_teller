import { LedgerNormalSide } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { StatementRange } from "@/lib/statement";

const statementRowLimit = 5_000;

export async function getAccountStatement(
  customerId: string,
  accountId: string,
  range: StatementRange,
) {
  const account = await prisma.account.findFirst({
    where: { id: accountId, customerId },
    select: {
      id: true,
      number: true,
      balance: true,
      ledgerAccount: {
        select: { id: true, normalSide: true },
      },
    },
  });
  if (!account) return { kind: "NOT_FOUND" } as const;
  if (!account.ledgerAccount) {
    return {
      kind: "OK",
      accountNumber: account.number,
      openingBalance: account.balance,
      rows: [],
      tooManyRows: false,
    } as const;
  }

  const ledgerAccount = account.ledgerAccount;
  const [activitySinceStart, transactions] = await Promise.all([
    prisma.ledgerEntry.aggregate({
      where: {
        ledgerAccountId: ledgerAccount.id,
        transaction: { status: "POSTED", postedAt: { gte: range.from } },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.transaction.findMany({
      where: {
        status: "POSTED",
        postedAt: { gte: range.from, lt: range.toExclusive },
        ledgerEntries: { some: { ledgerAccountId: ledgerAccount.id } },
      },
      include: {
        ledgerEntries: {
          where: { ledgerAccountId: ledgerAccount.id },
          select: { debit: true, credit: true },
        },
      },
      orderBy: [{ postedAt: "asc" }, { id: "asc" }],
      take: statementRowLimit + 1,
    }),
  ]);
  if (transactions.length > statementRowLimit) {
    return {
      kind: "OK",
      accountNumber: account.number,
      openingBalance: 0,
      rows: [],
      tooManyRows: true,
    } as const;
  }

  const debitsSinceStart = activitySinceStart._sum.debit ?? 0;
  const creditsSinceStart = activitySinceStart._sum.credit ?? 0;
  const netSinceStart = ledgerAccount.normalSide === LedgerNormalSide.CREDIT
    ? creditsSinceStart - debitsSinceStart
    : debitsSinceStart - creditsSinceStart;
  let runningBalance = account.balance - netSinceStart;
  const openingBalance = runningBalance;
  const rows = transactions.map((transaction) => {
    const entry = transaction.ledgerEntries[0];
    const debit = entry?.debit ?? 0;
    const credit = entry?.credit ?? 0;
    runningBalance += ledgerAccount.normalSide === LedgerNormalSide.CREDIT
      ? credit - debit
      : debit - credit;
    return {
      reference: transaction.reference,
      type: transaction.type,
      amount: transaction.amount,
      debit,
      credit,
      balance: runningBalance,
      postedAt: transaction.postedAt,
    };
  });

  return {
    kind: "OK",
    accountNumber: account.number,
    openingBalance,
    closingBalance: runningBalance,
    rows,
    tooManyRows: false,
  } as const;
}
