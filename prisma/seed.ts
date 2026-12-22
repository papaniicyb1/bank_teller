import { PrismaClient, AccountType, KycStatus, UserRole, UserStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const cashLedgerAccount = await prisma.ledgerAccount.upsert({
    where: { code: "CASH_ON_HAND" },
    update: {},
    create: {
      code: "CASH_ON_HAND",
      name: "Branch cash on hand",
      type: "CASH_ON_HAND",
      normalSide: "DEBIT",
      balance: 0,
    },
  });

  const branch = await prisma.branch.upsert({
    where: { code: "ACC" },
    update: {
      name: "Austin Central (demo)",
      location: "Fictional demo location, Austin, TX",
    },
    create: {
      name: "Austin Central (demo)",
      code: "ACC",
      location: "Fictional demo location, Austin, TX",
    },
  });

  const savings = await prisma.accountProduct.upsert({
    where: { id: "savings-product" },
    update: {},
    create: {
      id: "savings-product",
      name: "Everyday Savings",
      type: AccountType.SAVINGS,
      interestRate: 500,
      fees: 0,
      minimumBalance: 1000,
    },
  });

  const user = await prisma.user.upsert({
    where: { email: "ama.customer@example.com" },
    update: {
      phone: "+12025550100",
      customer: { update: { address: "Fictional Demo Address, Austin, TX" } },
    },
    create: {
      email: "ama.customer@example.com",
      phone: "+12025550100",
      passwordHash: "FAKE_DEMO_PASSWORD_HASH",
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
      customer: {
        create: {
          fullName: "Jordan Taylor",
          dateOfBirth: new Date("1992-06-15"),
          address: "Fictional Demo Address, Austin, TX",
          kycStatus: KycStatus.VERIFIED,
          accounts: {
            create: {
              number: "1000000001",
              product: { connect: { id: savings.id } },
              branch: { connect: { id: branch.id } },
              balance: 0,
              ledgerAccount: {
                create: {
                  code: "CUSTOMER:1000000001",
                  name: "Customer deposit account",
                  type: "CUSTOMER_DEPOSIT",
                  normalSide: "CREDIT",
                  balance: 0,
                },
              },
            },
          },
        },
      },
    },
  });

  const demoAccount = await prisma.account.findUnique({
    where: { number: "1000000001" },
    include: { ledgerAccount: true },
  });
  if (!demoAccount?.ledgerAccount) {
    throw new Error("The demo customer account is missing its ledger account");
  }
  const customerLedgerAccountId = demoAccount.ledgerAccount.id;

  await prisma.$transaction(async (transaction) => {
    const opening = await transaction.transaction.findUnique({
      where: { idempotencyKey: "seed:opening:1000000001" },
    });
    if (opening) return;

    await transaction.ledgerAccount.update({
      where: { id: cashLedgerAccount.id },
      data: { balance: { increment: 125000 } },
    });
    await transaction.ledgerAccount.update({
      where: { id: customerLedgerAccountId },
      data: { balance: { increment: 125000 } },
    });
    await transaction.account.update({
      where: { id: demoAccount.id },
      data: { balance: { increment: 125000 } },
    });
    await transaction.transaction.create({
      data: {
        reference: "DB-SEED-OPENING-1000000001",
        type: "DEPOSIT",
        status: "POSTED",
        amount: 125000,
        initiatedBy: "SYSTEM_SEED",
        idempotencyKey: "seed:opening:1000000001",
        requestHash: "system-seed-opening-balance-v1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        postedAt: new Date("2026-01-01T00:00:00.000Z"),
        ledgerEntries: {
          create: [
            { ledgerAccountId: cashLedgerAccount.id, debit: 125000 },
            { ledgerAccountId: customerLedgerAccountId, credit: 125000 },
          ],
        },
      },
    });
  });

  console.log(`Seeded fictional demo customer: ${user.email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
