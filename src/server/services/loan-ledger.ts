import { createHash, randomUUID } from "node:crypto";
import {
  LedgerAccountType,
  LedgerNormalSide,
  Prisma,
  TransactionType,
} from "@prisma/client";
import { formatMinorUnits, MAX_MINOR_UNITS_AMOUNT } from "@/lib/money";
import { createUserNotification } from "@/server/services/notifications";
import { LedgerOperationError } from "@/server/services/ledger";

type LoanPosting =
  | {
      kind: "DISBURSEMENT";
      loanId: string;
      initiatedBy: string;
    }
  | {
      kind: "REPAYMENT";
      loanId: string;
      repaymentId: string;
      initiatedBy: string;
    };

type JournalLine = { ledgerAccountId: string; debit: number; credit: number };

function balanceDelta(normalSide: LedgerNormalSide, line: JournalLine): number {
  return normalSide === "DEBIT" ? line.debit - line.credit : line.credit - line.debit;
}

export async function postLoanLedgerMovement(
  transaction: Prisma.TransactionClient,
  posting: LoanPosting,
) {
  const loan = await transaction.loan.findUnique({
    where: { id: posting.loanId },
    include: {
      account: { include: { ledgerAccount: true } },
      customer: { select: { userId: true } },
    },
  });
  if (!loan || loan.account.status !== "ACTIVE" || !loan.account.ledgerAccount) {
    throw new LedgerOperationError("ACCOUNT_NOT_FOUND", "The loan deposit account is unavailable.");
  }
  if (loan.customerId !== loan.account.customerId) {
    throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The loan is not linked to its customer's account.");
  }
  if (
    (posting.kind === "DISBURSEMENT" && (loan.status !== "APPROVED" || loan.disbursementTransactionId)) ||
    (posting.kind === "REPAYMENT" && (loan.status !== "ACTIVE" || !loan.disbursementTransactionId))
  ) {
    throw new LedgerOperationError("INVALID_REQUEST", "The loan is not in a state that can be posted.");
  }
  if (loan.account.ledgerAccount.type !== LedgerAccountType.CUSTOMER_DEPOSIT) {
    throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The customer deposit ledger is misconfigured.");
  }

  const repayment = posting.kind === "REPAYMENT"
    ? await transaction.loanRepayment.findUnique({ where: { id: posting.repaymentId } })
    : null;
  if (posting.kind === "REPAYMENT" && (!repayment || repayment.loanId !== loan.id)) {
    throw new LedgerOperationError("INVALID_REQUEST", "The repayment schedule entry is invalid.");
  }

  const idempotencyKey = posting.kind === "DISBURSEMENT"
    ? `loan-disbursement:${loan.id}`
    : `loan-repayment:${repayment!.id}`;
  const postingAmount = posting.kind === "DISBURSEMENT" ? loan.amount : repayment!.amount;
  const principalAmount = posting.kind === "DISBURSEMENT" ? loan.amount : repayment!.principalAmount;
  const interestAmount = posting.kind === "DISBURSEMENT" ? 0 : repayment!.interestAmount;
  if (
    !Number.isSafeInteger(postingAmount) ||
    postingAmount <= 0 ||
    !Number.isSafeInteger(principalAmount) ||
    principalAmount <= 0 ||
    !Number.isSafeInteger(interestAmount) ||
    interestAmount < 0 ||
    principalAmount + interestAmount !== postingAmount
  ) {
    throw new LedgerOperationError("INVALID_AMOUNT", "The loan posting amounts are invalid.");
  }

  const requestHash = createHash("sha256")
    .update(JSON.stringify({ kind: posting.kind, loanId: loan.id, repaymentId: repayment?.id, postingAmount }))
    .digest("hex");
  const existing = await transaction.transaction.findUnique({
    where: { idempotencyKey },
    include: { ledgerEntries: true },
  });
  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw new LedgerOperationError("IDEMPOTENCY_CONFLICT", "The loan posting key was reused.");
    }
    return existing;
  }

  const loanReceivable = await transaction.ledgerAccount.upsert({
    where: { code: "LOAN_RECEIVABLE" },
    create: {
      code: "LOAN_RECEIVABLE",
      name: "Simulated loan receivables",
      type: LedgerAccountType.LOAN_RECEIVABLE,
      normalSide: LedgerNormalSide.DEBIT,
    },
    update: {},
  });
  const interestIncome = posting.kind === "REPAYMENT"
    ? await transaction.ledgerAccount.upsert({
        where: { code: "LOAN_INTEREST_INCOME" },
        create: {
          code: "LOAN_INTEREST_INCOME",
          name: "Simulated loan interest income",
          type: LedgerAccountType.LOAN_INTEREST_INCOME,
          normalSide: LedgerNormalSide.CREDIT,
        },
        update: {},
      })
    : null;
  if (
    loanReceivable.type !== LedgerAccountType.LOAN_RECEIVABLE ||
    loanReceivable.normalSide !== LedgerNormalSide.DEBIT ||
    (interestIncome &&
      (interestIncome.type !== LedgerAccountType.LOAN_INTEREST_INCOME ||
        interestIncome.normalSide !== LedgerNormalSide.CREDIT))
  ) {
    throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The demo loan ledger accounts are misconfigured.");
  }

  await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "Account" WHERE "id" = ${loan.account.id} FOR UPDATE
  `);
  const accountIds = [loan.account.ledgerAccount.id, loanReceivable.id, ...(interestIncome ? [interestIncome.id] : [])].sort();
  await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "LedgerAccount"
    WHERE "id" IN (${Prisma.join(accountIds)})
    ORDER BY "id"
    FOR UPDATE
  `);
  const ledgers = await transaction.ledgerAccount.findMany({
    where: { id: { in: accountIds } },
    include: { account: true },
  });
  if (ledgers.length !== accountIds.length) {
    throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "A loan ledger account is missing.");
  }

  const lines: JournalLine[] = posting.kind === "DISBURSEMENT"
    ? [
        { ledgerAccountId: loanReceivable.id, debit: principalAmount, credit: 0 },
        { ledgerAccountId: loan.account.ledgerAccount.id, debit: 0, credit: postingAmount },
      ]
    : [
        { ledgerAccountId: loan.account.ledgerAccount.id, debit: postingAmount, credit: 0 },
        { ledgerAccountId: loanReceivable.id, debit: 0, credit: principalAmount },
        { ledgerAccountId: interestIncome!.id, debit: 0, credit: interestAmount },
      ];
  const debits = lines.reduce((sum, line) => sum + line.debit, 0);
  const credits = lines.reduce((sum, line) => sum + line.credit, 0);
  if (debits !== credits || debits !== postingAmount) {
    throw new LedgerOperationError("LEDGER_IMBALANCED", "The loan journal is not balanced.");
  }

  const linesByLedger = new Map(lines.map((line) => [line.ledgerAccountId, line]));
  const nextBalances = new Map<string, number>();
  for (const ledger of ledgers) {
    const line = linesByLedger.get(ledger.id);
    if (!line) continue;
    const nextBalance = ledger.balance + balanceDelta(ledger.normalSide, line);
    if (!Number.isSafeInteger(nextBalance) || nextBalance < 0) {
      throw new LedgerOperationError("INSUFFICIENT_FUNDS", "The account does not have enough demo funds.");
    }
    if (nextBalance > MAX_MINOR_UNITS_AMOUNT) {
      throw new LedgerOperationError("INVALID_AMOUNT", "The loan posting exceeds the supported balance range.");
    }
    if (ledger.account && ledger.account.balance !== ledger.balance) {
      throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The account balance does not match its ledger balance.");
    }
    nextBalances.set(ledger.id, nextBalance);
  }
  if (posting.kind === "REPAYMENT") {
    const receivableBalance = ledgers.find((ledger) => ledger.id === loanReceivable.id)?.balance ?? 0;
    if (receivableBalance < principalAmount) {
      throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The outstanding demo loan principal is insufficient.");
    }
  }

  const created = await transaction.transaction.create({
    data: {
      reference: `DB-${randomUUID().replaceAll("-", "").toUpperCase()}`,
      type: posting.kind === "DISBURSEMENT"
        ? TransactionType.LOAN_DISBURSEMENT
        : TransactionType.LOAN_REPAYMENT,
      amount: postingAmount,
      status: "PENDING",
      initiatedBy: posting.initiatedBy,
      idempotencyKey,
      requestHash,
    },
  });
  await transaction.ledgerEntry.createMany({
    data: lines.map((line) => ({ transactionId: created.id, ...line })),
  });
  for (const ledger of ledgers) {
    const balance = nextBalances.get(ledger.id);
    if (balance === undefined) continue;
    await transaction.ledgerAccount.update({ where: { id: ledger.id }, data: { balance } });
    if (ledger.account) {
      await transaction.account.update({ where: { id: ledger.account.id }, data: { balance } });
    }
  }
  const posted = await transaction.transaction.update({
    where: { id: created.id },
    data: { status: "POSTED", postedAt: new Date() },
  });
  await createUserNotification(transaction, {
    userId: loan.customer.userId,
    category: "TRANSACTION",
    message: posting.kind === "DISBURSEMENT"
      ? `A simulated loan disbursement of ${formatMinorUnits(postingAmount)} was credited to your demo account. Reference: ${posted.reference}.`
      : `A simulated loan repayment of ${formatMinorUnits(postingAmount)} was posted. Reference: ${posted.reference}.`,
  });
  return posted;
}
