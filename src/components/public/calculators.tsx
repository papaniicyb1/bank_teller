"use client";

import { useMemo, useState } from "react";
import { demoLoanConfig } from "@/config/products";
import { calculateFlatRateSchedule } from "@/lib/loans";
import { formatMinorUnits, parseUsdToMinorUnits } from "@/lib/money";

export function LoanCalculator() {
  const [amount, setAmount] = useState(10000);
  const [months, setMonths] = useState(12);
  const schedule = useMemo(
    () => calculateFlatRateSchedule(parseUsdToMinorUnits(String(amount)), months),
    [amount, months],
  );
  const totalInterest = schedule.reduce(
    (total, installment) => total + installment.interestAmount,
    0,
  );
  const totalRepayment = schedule.reduce(
    (total, installment) => total + installment.amount,
    0,
  );
  const annualRatePercent = (
    demoLoanConfig.annualFlatRateBasisPoints / 100
  ).toFixed(2);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="loan-calc-title">
      <h2 id="loan-calc-title" className="text-xl font-bold">Repayment estimator</h2>
      <p className="mt-1 text-sm text-slate-500">Illustration only; assumes a {annualRatePercent}% annual flat rate. This is not a credit offer.</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Amount (USD)
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="500" max="100000" step="100" value={amount} onChange={(event) => setAmount(Math.min(100000, Math.max(500, Number(event.target.value) || 500)))} />
        </label>
        <label className="text-sm font-medium">
          Term (months)
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="1" max="60" value={months} onChange={(event) => setMonths(Math.min(60, Math.max(1, Number(event.target.value) || 1)))} />
        </label>
      </div>
      <dl className="mt-5 grid gap-3 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-950 sm:grid-cols-2">
        <div><dt>Estimated monthly payment</dt><dd className="font-bold">{formatMinorUnits(schedule[0]?.amount ?? 0)}</dd></div>
        <div><dt>Estimated total interest</dt><dd className="font-bold">{formatMinorUnits(totalInterest)}</dd></div>
        <div><dt>Estimated total repayment</dt><dd className="font-bold">{formatMinorUnits(totalRepayment)}</dd></div>
        <div><dt>Fees</dt><dd className="font-bold">{formatMinorUnits(demoLoanConfig.feesMinorUnits)}</dd></div>
        <div className="sm:col-span-2"><dt>APR</dt><dd className="font-bold">Not calculated in this demo</dd></div>
      </dl>
    </section>
  );
}

export function CurrencyConverter() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="currency-title">
      <h2 id="currency-title" className="text-xl font-bold">Currency availability</h2>
      <p className="mt-1 text-sm text-slate-500">This student simulation uses US dollars (USD) only. Currency conversion and foreign-exchange quotes are not available.</p>
    </section>
  );
}
