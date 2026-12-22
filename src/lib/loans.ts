export const DEMO_ANNUAL_RATE_BASIS_POINTS = 1200;

export type LoanInstallment = {
  dueDate: Date;
  amount: number;
  principalAmount: number;
  interestAmount: number;
};

export function calculateFlatRateSchedule(
  principalPesewas: number,
  termMonths: number,
  startDate = new Date(),
): LoanInstallment[] {
  if (!Number.isSafeInteger(principalPesewas) || principalPesewas <= 0) {
    throw new Error("Loan principal must be positive whole pesewas.");
  }
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 60) {
    throw new Error("Loan term must be between 1 and 60 months.");
  }

  const totalInterest = Math.round(
    (principalPesewas * DEMO_ANNUAL_RATE_BASIS_POINTS * termMonths) / (10_000 * 12),
  );
  const totalRepayment = principalPesewas + totalInterest;
  if (!Number.isSafeInteger(totalRepayment)) {
    throw new Error("Calculated repayment exceeds the supported range.");
  }
  const regularPrincipal = Math.floor(principalPesewas / termMonths);
  const regularInterest = Math.floor(totalInterest / termMonths);
  const firstDueMonth = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));

  return Array.from({ length: termMonths }, (_, index) => {
    const principalAmount = index === termMonths - 1
      ? principalPesewas - regularPrincipal * (termMonths - 1)
      : regularPrincipal;
    const interestAmount = index === termMonths - 1
      ? totalInterest - regularInterest * (termMonths - 1)
      : regularInterest;
    return {
      dueDate: new Date(Date.UTC(firstDueMonth.getUTCFullYear(), firstDueMonth.getUTCMonth() + index, 1)),
      amount: principalAmount + interestAmount,
      principalAmount,
      interestAmount,
    };
  });
}
