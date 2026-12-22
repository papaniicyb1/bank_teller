"use client";

import { useMemo, useState } from "react";

export function LoanCalculator() {
  const [amount, setAmount] = useState(10000);
  const [months, setMonths] = useState(12);
  const monthlyRate = 0.18 / 12;
  const payment = useMemo(() => {
    if (monthlyRate === 0) return amount / months;
    return amount * monthlyRate / (1 - (1 + monthlyRate) ** -months);
  }, [amount, months, monthlyRate]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="loan-calc-title">
      <h2 id="loan-calc-title" className="text-xl font-bold">Repayment estimator</h2>
      <p className="mt-1 text-sm text-slate-500">Illustration only; assumes an 18% annual rate and excludes fees.</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Amount (GHS)
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="500" max="200000" step="100" value={amount} onChange={(event) => setAmount(Math.min(200000, Math.max(500, Number(event.target.value) || 500)))} />
        </label>
        <label className="text-sm font-medium">
          Term (months)
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="1" max="60" value={months} onChange={(event) => setMonths(Math.min(60, Math.max(1, Number(event.target.value) || 1)))} />
        </label>
      </div>
      <p className="mt-5 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-950">
        Estimated monthly repayment: <strong>GHS {Number.isFinite(payment) ? payment.toFixed(2) : "0.00"}</strong>
      </p>
    </section>
  );
}

export function CurrencyConverter() {
  const [cedis, setCedis] = useState(100);
  const [rate, setRate] = useState(0.065);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="currency-title">
      <h2 id="currency-title" className="text-xl font-bold">Currency converter</h2>
      <p className="mt-1 text-sm text-slate-500">Example rate only. Not a live quote or offer.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Ghana cedis (GHS)
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="0" step="0.01" value={cedis} onChange={(event) => setCedis(Math.max(0, Number(event.target.value) || 0))} />
        </label>
        <label className="text-sm font-medium">
          Illustrative USD per GHS
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" type="number" min="0" step="0.001" value={rate} onChange={(event) => setRate(Math.max(0, Number(event.target.value) || 0))} />
        </label>
      </div>
      <p className="mt-5 rounded-lg bg-slate-100 p-4 text-sm">
        Example conversion: <strong>USD {(cedis * rate).toFixed(2)}</strong>
      </p>
    </section>
  );
}
