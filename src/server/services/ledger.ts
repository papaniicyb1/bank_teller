import { createHash, randomUUID } from "node:crypto";
import {
  BillPaymentType,
  LedgerAccountType,
  LedgerNormalSide,
  Prisma,
  TransactionType,
} from "@prisma/client";
import { formatMinorUnits, MAX_MINOR_UNITS_AMOUNT } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

type LedgerOperation = {
  type: Extract<
    TransactionType,
    "DEPOSIT" | "WITHDRAWAL" | "TRANSFER" | "PAYMENT" | "GOAL_FUNDING"
  >;
  amountMinorUnits: number;
  initiatedBy: string;
  idempotencyKey: string;
  accountNumbers: string[];
  branchId?: string;
  billPayment?: {
    customerId: string;
    type: BillPaymentType;
    accountReference: string;
  };
  goalFunding?: {
    customerId: string;
    goalId: string;
  };
};

type JournalLine = {
  ledgerAccountId: string;
  debit: number;
  credit: number;
};

export class LedgerOperationError extends Error {
  constructor(
    public readonly code:
      | "INVALID_AMOUNT"
      | "INVALID_REQUEST"
      | "ACCOUNT_NOT_FOUND"
      | "ACCOUNT_NOT_ACTIVE"
      | "INSUFFICIENT_FUNDS"
      | "TREASURY_NOT_CONFIGURED"
      | "IDEMPOTENCY_CONFLICT"
      | "LEDGER_IMBALANCED"
      | "LEDGER_OUT_OF_SYNC",
    message: string,
  ) {
    super(message);
    this.name = "LedgerOperationError";
  }
}

function requestHash(operation: LedgerOperation): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        type: operation.type,
        amountMinorUnits: operation.amountMinorUnits,
        initiatedBy: operation.initiatedBy,
        accountNumbers: operation.accountNumbers,
        branchId: operation.branchId,
        billPayment: operation.billPayment,
        goalFunding: operation.goalFunding,
      }),
    )
    .digest("hex");
}

function validateOperation(operation: LedgerOperation) {
  if (
    !Number.isSafeInteger(operation.amountMinorUnits) ||
    operation.amountMinorUnits <= 0 ||
    operation.amountMinorUnits > MAX_MINOR_UNITS_AMOUNT
  ) {
    throw new LedgerOperationError("INVALID_AMOUNT", "Amount must be positive whole minor units.");
  }
  if (
    !operation.initiatedBy ||
    operation.initiatedBy.length > 191 ||
    (operation.branchId !== undefined && !operation.branchId) ||
    !/^[A-Za-z0-9._:-]{16,128}$/.test(operation.idempotencyKey) ||
    operation.accountNumbers.length !==
      (operation.type === "TRANSFER" ? 2 : 1) ||
    operation.accountNumbers.some((number) => !/^\d{6,20}$/.test(number)) ||
    new Set(operation.accountNumbers).size !== operation.accountNumbers.length ||
    (operation.type === "PAYMENT" &&
      (!operation.billPayment?.customerId ||
        operation.billPayment.accountReference.trim().length < 2 ||
        operation.billPayment.accountReference.length > 64)) ||
    (operation.type !== "PAYMENT" && operation.billPayment !== undefined) ||
    (operation.type === "GOAL_FUNDING" &&
      (!operation.goalFunding?.customerId || !operation.goalFunding.goalId)) ||
    (operation.type !== "GOAL_FUNDING" && operation.goalFunding !== undefined)
  ) {
    throw new LedgerOperationError("INVALID_REQUEST", "Transaction details are invalid.");
  }
}

function getBalanceDelta(
  normalSide: LedgerNormalSide,
  debit: number,
  credit: number,
): number {
  return normalSide === "DEBIT" ? debit - credit : credit - debit;
}

async function post(operation: LedgerOperation) {
  validateOperation(operation);
  const hash = requestHash(operation);

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { idempotencyKey: operation.idempotencyKey },
        include: { ledgerEntries: true },
      });
      if (existing) {
        if (existing.requestHash !== hash) {
          throw new LedgerOperationError(
            "IDEMPOTENCY_CONFLICT",
            "This idempotency key was already used for a different request.",
          );
        }
        return existing;
      }

      const initialAccounts = await tx.account.findMany({
        where: { number: { in: operation.accountNumbers } },
        include: { ledgerAccount: true },
        orderBy: { id: "asc" },
      });
      if (initialAccounts.length !== operation.accountNumbers.length) {
        throw new LedgerOperationError("ACCOUNT_NOT_FOUND", "An account could not be found.");
      }
      if (initialAccounts.some((account) => !account.ledgerAccount)) {
        throw new LedgerOperationError(
          "LEDGER_OUT_OF_SYNC",
          "An account is missing its ledger account.",
        );
      }

      const accountIds = initialAccounts.map((account) => account.id);
      await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT "id" FROM "Account"
        WHERE "id" IN (${Prisma.join(accountIds)})
        ORDER BY "id"
        FOR UPDATE
      `);

      const accounts = await tx.account.findMany({
        where: { id: { in: accountIds } },
        include: { ledgerAccount: true },
      });
      if (
        accounts.length !== accountIds.length ||
        accounts.some((account) => !account.ledgerAccount)
      ) {
        throw new LedgerOperationError(
          "LEDGER_OUT_OF_SYNC",
          "An account is missing its ledger account.",
        );
      }
      if (accounts.some((account) => account.status !== "ACTIVE")) {
        throw new LedgerOperationError("ACCOUNT_NOT_ACTIVE", "Every account must be active.");
      }
      if (
        operation.billPayment &&
        accounts[0].customerId !== operation.billPayment.customerId
      ) {
        throw new LedgerOperationError("ACCOUNT_NOT_FOUND", "An account could not be found.");
      }
      if (
        operation.branchId !== undefined &&
        accounts.some((account) => account.branchId !== operation.branchId)
      ) {
        throw new LedgerOperationError("ACCOUNT_NOT_FOUND", "An account could not be found at this branch.");
      }

      const byNumber = new Map(accounts.map((account) => [account.number, account]));
      const cashAccount = operation.type === "DEPOSIT" || operation.type === "WITHDRAWAL"
        ? await tx.ledgerAccount.findUnique({ where: { code: "CASH_ON_HAND" } })
        : null;
      if (
        (operation.type === "DEPOSIT" || operation.type === "WITHDRAWAL") &&
        (!cashAccount || cashAccount.type !== LedgerAccountType.CASH_ON_HAND)
      ) {
        throw new LedgerOperationError(
          "TREASURY_NOT_CONFIGURED",
          "The demo cash ledger account is not configured.",
        );
      }
      const clearingAccount = operation.type === "PAYMENT"
        ? await tx.ledgerAccount.upsert({
            where: { code: "BILL_PAYMENT_CLEARING" },
            create: {
              code: "BILL_PAYMENT_CLEARING",
              name: "Simulated bill payment clearing",
              type: LedgerAccountType.CLEARING,
              normalSide: LedgerNormalSide.CREDIT,
            },
            update: {},
          })
        : null;
      if (
        operation.type === "PAYMENT" &&
        (!clearingAccount ||
          clearingAccount.type !== LedgerAccountType.CLEARING ||
          clearingAccount.normalSide !== LedgerNormalSide.CREDIT)
      ) {
        throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "The bill payment clearing account is not configured.");
      }

      const source = byNumber.get(operation.accountNumbers[0]);
      const destination =
        operation.type === "TRANSFER" ? byNumber.get(operation.accountNumbers[1]) : undefined;
      if (!source?.ledgerAccount || (operation.type === "TRANSFER" && !destination?.ledgerAccount)) {
        throw new LedgerOperationError("ACCOUNT_NOT_FOUND", "An account could not be found.");
      }
      if (
        source.ledgerAccount.type !== LedgerAccountType.CUSTOMER_DEPOSIT ||
        (destination && destination.ledgerAccount?.type !== LedgerAccountType.CUSTOMER_DEPOSIT)
      ) {
        throw new LedgerOperationError("INVALID_REQUEST", "A customer deposit account is required.");
      }

      let goal:
        | {
            id: string;
            customerId: string;
            targetAmount: number;
            currentAmount: number;
            status: string;
            ledgerAccount: {
              id: string;
              type: LedgerAccountType;
              normalSide: LedgerNormalSide;
            };
          }
        | undefined;
      if (operation.type === "GOAL_FUNDING") {
        await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT "id" FROM "SavingsGoal"
          WHERE "id" = ${operation.goalFunding!.goalId}
          FOR UPDATE
        `);
        goal =
          (await tx.savingsGoal.findUnique({
            where: { id: operation.goalFunding!.goalId },
            include: {
              ledgerAccount: {
                select: { id: true, type: true, normalSide: true },
              },
            },
          })) ?? undefined;
        if (
          !goal ||
          goal.customerId !== operation.goalFunding!.customerId ||
          goal.status !== "ACTIVE" ||
          goal.currentAmount + operation.amountMinorUnits > goal.targetAmount ||
          goal.ledgerAccount.type !== LedgerAccountType.SAVINGS_GOAL ||
          goal.ledgerAccount.normalSide !== LedgerNormalSide.CREDIT
        ) {
          throw new LedgerOperationError(
            "INVALID_REQUEST",
            "The savings goal is unavailable or this funding amount would exceed its target.",
          );
        }
      }

      const lines: JournalLine[] =
        operation.type === "DEPOSIT"
          ? [
              { ledgerAccountId: cashAccount!.id, debit: operation.amountMinorUnits, credit: 0 },
              { ledgerAccountId: source.ledgerAccount.id, debit: 0, credit: operation.amountMinorUnits },
            ]
          : operation.type === "WITHDRAWAL"
            ? [
                { ledgerAccountId: source.ledgerAccount.id, debit: operation.amountMinorUnits, credit: 0 },
                { ledgerAccountId: cashAccount!.id, debit: 0, credit: operation.amountMinorUnits },
              ]
            : operation.type === "TRANSFER"
              ? [
                { ledgerAccountId: source.ledgerAccount.id, debit: operation.amountMinorUnits, credit: 0 },
                { ledgerAccountId: destination!.ledgerAccount!.id, debit: 0, credit: operation.amountMinorUnits },
                ]
              : operation.type === "GOAL_FUNDING"
                ? [
                    { ledgerAccountId: source.ledgerAccount.id, debit: operation.amountMinorUnits, credit: 0 },
                    { ledgerAccountId: goal!.ledgerAccount.id, debit: 0, credit: operation.amountMinorUnits },
                  ]
                : [
                  { ledgerAccountId: source.ledgerAccount.id, debit: operation.amountMinorUnits, credit: 0 },
                  { ledgerAccountId: clearingAccount!.id, debit: 0, credit: operation.amountMinorUnits },
                ];

      const debits = lines.reduce((sum, line) => sum + line.debit, 0);
      const credits = lines.reduce((sum, line) => sum + line.credit, 0);
      if (debits !== credits || debits !== operation.amountMinorUnits) {
        throw new LedgerOperationError("LEDGER_IMBALANCED", "Transaction entries are not balanced.");
      }

      const ledgerIds = [...new Set(lines.map((line) => line.ledgerAccountId))].sort();
      await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT "id" FROM "LedgerAccount"
        WHERE "id" IN (${Prisma.join(ledgerIds)})
        ORDER BY "id"
        FOR UPDATE
      `);
      const ledgerAccounts = await tx.ledgerAccount.findMany({
        where: { id: { in: ledgerIds } },
        include: { account: true, savingsGoal: true },
      });
      if (ledgerAccounts.length !== ledgerIds.length) {
        throw new LedgerOperationError("LEDGER_OUT_OF_SYNC", "A ledger account is missing.");
      }

      const lineByLedgerId = new Map(lines.map((line) => [line.ledgerAccountId, line]));
      const balances = new Map<string, number>();
      for (const ledgerAccount of ledgerAccounts) {
        const line = lineByLedgerId.get(ledgerAccount.id);
        if (!line) continue;
        const delta = getBalanceDelta(ledgerAccount.normalSide, line.debit, line.credit);
        const balance = ledgerAccount.balance + delta;
        if (!Number.isSafeInteger(balance) || balance < 0) {
          throw new LedgerOperationError(
            "INSUFFICIENT_FUNDS",
            "The transaction would overdraw an account.",
          );
        }
        if (balance > MAX_MINOR_UNITS_AMOUNT) {
          throw new LedgerOperationError(
            "INVALID_AMOUNT",
            "The transaction exceeds the supported account balance range.",
          );
        }
        if (
          ledgerAccount.account &&
          ledgerAccount.account.balance !== ledgerAccount.balance
        ) {
          throw new LedgerOperationError(
            "LEDGER_OUT_OF_SYNC",
            "The account balance does not match its ledger balance.",
          );
        }
        if (
          ledgerAccount.savingsGoal &&
          ledgerAccount.savingsGoal.currentAmount !== ledgerAccount.balance
        ) {
          throw new LedgerOperationError(
            "LEDGER_OUT_OF_SYNC",
            "The savings goal balance does not match its ledger balance.",
          );
        }
        balances.set(ledgerAccount.id, balance);
      }

      const transaction = await tx.transaction.create({
        data: {
          reference: `DB-${randomUUID().replaceAll("-", "").toUpperCase()}`,
          type: operation.type,
          amount: operation.amountMinorUnits,
          status: "PENDING",
          initiatedBy: operation.initiatedBy,
          idempotencyKey: operation.idempotencyKey,
          requestHash: hash,
        },
      });

      await tx.ledgerEntry.createMany({
        data: lines.map((line) => ({ transactionId: transaction.id, ...line })),
      });
      if (operation.billPayment) {
        await tx.billPayment.create({
          data: {
            customerId: operation.billPayment.customerId,
            accountId: source.id,
            transactionId: transaction.id,
            type: operation.billPayment.type,
            accountReference: operation.billPayment.accountReference.trim(),
          },
        });
      }

      for (const ledgerAccount of ledgerAccounts) {
        const balance = balances.get(ledgerAccount.id);
        if (balance === undefined) continue;
        await tx.ledgerAccount.update({
          where: { id: ledgerAccount.id },
          data: { balance },
        });
        if (ledgerAccount.account) {
          await tx.account.update({
            where: { id: ledgerAccount.account.id },
            data: { balance },
          });
        }
        if (ledgerAccount.savingsGoal) {
          await tx.savingsGoal.update({
            where: { id: ledgerAccount.savingsGoal.id },
            data: { currentAmount: balance },
          });
        }
      }

      const posted = await tx.transaction.update({
        where: { id: transaction.id },
        data: { status: "POSTED", postedAt: new Date() },
        include: { ledgerEntries: true },
      });
      const customers = await tx.customer.findMany({
        where: { id: { in: accounts.map((account) => account.customerId) } },
        select: { userId: true },
      });
      for (const customer of customers) {
        await createUserNotification(tx, {
          userId: customer.userId,
          category: "TRANSACTION",
          message: `A simulated ${operation.type.toLowerCase()} of ${formatMinorUnits(operation.amountMinorUnits)} was posted. Reference: ${posted.reference}.`,
        });
      }
      return posted;
    });
  } catch (error) {
    if (error instanceof LedgerOperationError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.transaction.findUnique({
        where: { idempotencyKey: operation.idempotencyKey },
        include: { ledgerEntries: true },
      });
      if (existing?.requestHash === hash) return existing;
      if (existing) {
        throw new LedgerOperationError(
          "IDEMPOTENCY_CONFLICT",
          "This idempotency key was already used for a different request.",
        );
      }
    }
    throw error;
  }
}

export function postDeposit(input: Omit<LedgerOperation, "type" | "accountNumbers"> & { accountNumber: string }) {
  return post({
    type: TransactionType.DEPOSIT,
    amountMinorUnits: input.amountMinorUnits,
    initiatedBy: input.initiatedBy,
    idempotencyKey: input.idempotencyKey,
    accountNumbers: [input.accountNumber],
    branchId: input.branchId,
  });
}

export function postWithdrawal(input: Omit<LedgerOperation, "type" | "accountNumbers"> & { accountNumber: string }) {
  return post({
    type: TransactionType.WITHDRAWAL,
    amountMinorUnits: input.amountMinorUnits,
    initiatedBy: input.initiatedBy,
    idempotencyKey: input.idempotencyKey,
    accountNumbers: [input.accountNumber],
    branchId: input.branchId,
  });
}

export function postTransfer(
  input: Omit<LedgerOperation, "type" | "accountNumbers"> & {
    sourceAccountNumber: string;
    destinationAccountNumber: string;
  },
) {
  return post({
    type: TransactionType.TRANSFER,
    amountMinorUnits: input.amountMinorUnits,
    initiatedBy: input.initiatedBy,
    idempotencyKey: input.idempotencyKey,
    accountNumbers: [input.sourceAccountNumber, input.destinationAccountNumber],
  });
}

export function postBillPayment(
  input: Omit<LedgerOperation, "type" | "accountNumbers" | "billPayment"> & {
    accountNumber: string;
    customerId: string;
    billerType: BillPaymentType;
    accountReference: string;
  },
) {
  return post({
    type: TransactionType.PAYMENT,
    amountMinorUnits: input.amountMinorUnits,
    initiatedBy: input.initiatedBy,
    idempotencyKey: input.idempotencyKey,
    accountNumbers: [input.accountNumber],
    billPayment: {
      customerId: input.customerId,
      type: input.billerType,
      accountReference: input.accountReference,
    },
  });
}

export function postGoalFunding(
  input: Omit<LedgerOperation, "type" | "accountNumbers" | "goalFunding"> & {
    accountNumber: string;
    customerId: string;
    goalId: string;
  },
) {
  return post({
    type: TransactionType.GOAL_FUNDING,
    amountMinorUnits: input.amountMinorUnits,
    initiatedBy: input.initiatedBy,
    idempotencyKey: input.idempotencyKey,
    accountNumbers: [input.accountNumber],
    goalFunding: {
      customerId: input.customerId,
      goalId: input.goalId,
    },
  });
}
