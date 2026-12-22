import { demoLoanConfig } from "../config/products";

export const DEMO_ANNUAL_RATE_BASIS_POINTS =
  demoLoanConfig.annualFlatRateBasisPoints;

export type LoanInstallment = {
  dueDate: Date;
  amount: number;
  principalAmount: number;
  interestAmount: number;
};

export function calculateFlatRateSchedule(
  principalMinorUnits: number,
  termMonths: number,
  startDate = new Date(),
): LoanInstallment[] {
  if (!Number.isSafeInteger(principalMinorUnits) || principalMinorUnits <= 0) {
    throw new Error("Loan principal must be positive whole minor units.");
  }
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 60) {
    throw new Error("Loan term must be between 1 and 60 months.");
  }

  const totalInterest = Math.round(
    (principalMinorUnits * DEMO_ANNUAL_RATE_BASIS_POINTS * termMonths) / (10_000 * 12),
  );
  const totalRepayment = principalMinorUnits + totalInterest;
  if (!Number.isSafeInteger(totalRepayment)) {
    throw new Error("Calculated repayment exceeds the supported range.");
  }
  const regularPrincipal = Math.floor(principalMinorUnits / termMonths);
  const regularInterest = Math.floor(totalInterest / termMonths);
  const firstDueMonth = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));

  return Array.from({ length: termMonths }, (_, index) => {
    const principalAmount = index === termMonths - 1
      ? principalMinorUnits - regularPrincipal * (termMonths - 1)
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
