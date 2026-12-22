"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatMinorUnits } from "@/lib/money";

type Account = { id: string; number: string; product: { name: string } };
type Loan = {
  id: string;
  amount: number;
  rate: number;
  term: number;
  status: string;
  recommendationNote: string | null;
  decisionNote: string | null;
  account: { number: string };
  repayments: {
    id: string;
    dueDate: string;
    amount: number;
    principalAmount: number;
    interestAmount: number;
    paidAt: string | null;
  }[];
};

export function LoanWorkspace({ accounts, loans }: { accounts: Account[]; loans: Loan[] }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [term, setTerm] = useState("12");
  const [busy, setBusy] = useState(false);
  const [repayingId, setRepayingId] = useState("");
  const [repaymentOtp, setRepaymentOtp] = useState("");
  const [notice, setNotice] = useState("");

  async function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/portal/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, amount, term: Number(term) }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The application could not be submitted.");
        return;
      }
      setAmount("");
      setNotice("Loan application submitted for review.");
      router.refresh();
    } catch {
      setNotice("The application could not be submitted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function repay(event: FormEvent<HTMLFormElement>, loanId: string, repaymentId: string) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/loans/${loanId}/repayments/${repaymentId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: repaymentOtp }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The repayment could not be completed.");
        return;
      }
      setRepaymentOtp("");
      setRepayingId("");
      setNotice(`Simulated loan repayment posted. Reference ${result.reference}.`);
      router.refresh();
    } catch {
      setNotice("The repayment service is unavailable. Check your loan history before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={apply} className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Apply for a demo loan</h2>
        <p className="mt-1 text-sm text-slate-600">Illustrative flat-rate estimate: 12% annually. Approval posts a simulated disbursement to your demo account; repayments use demo funds and do not involve a real lender.</p>
        {accounts.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium">Deposit account
              <select required value={accountId} onChange={(event) => setAccountId(event.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2">
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.product.name} · {account.number}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Amount (USD)
              <input required inputMode="decimal" min="100" max="100000" step="0.01" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Term
              <select value={term} onChange={(event) => setTerm(event.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2">
                {[6, 12, 18, 24, 36, 48, 60].map((months) => <option key={months} value={months}>{months} months</option>)}
              </select>
            </label>
          </div>
        ) : <p className="mt-3 text-sm text-slate-600">An active deposit account is required to apply.</p>}
        <button disabled={busy || !accounts.length} className="mt-4 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Submit loan application</button>
      </form>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Applications and schedules</h2>
        {loans.map((loan) => (
          <article key={loan.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-semibold">{formatMinorUnits(loan.amount)} · {loan.term} months</h3>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{loan.status.toLowerCase()}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Account {loan.account.number} · illustrative rate {loan.rate / 100}% p.a.</p>
            {loan.recommendationNote && <p className="mt-3 text-sm text-slate-600">Loan officer: {loan.recommendationNote}</p>}
            {loan.decisionNote && <p className="mt-2 text-sm text-slate-600">Decision: {loan.decisionNote}</p>}
            {loan.repayments.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-emerald-800">View illustrative repayment schedule ({loan.repayments.length})</summary>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {loan.repayments.map((repayment) => (
                    <li key={repayment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span>{new Date(repayment.dueDate).toLocaleDateString()} {repayment.paidAt ? "· paid" : "· unpaid"} · principal {formatMinorUnits(repayment.principalAmount)} · interest {formatMinorUnits(repayment.interestAmount)}</span>
                      <span className="font-semibold">{formatMinorUnits(repayment.amount)}</span>
                      {!repayment.paidAt && loan.status === "ACTIVE" && loan.repayments.find((item) => !item.paidAt)?.id === repayment.id && (
                        repayingId === repayment.id ? (
                          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => void repay(event, loan.id, repayment.id)}>
                            <label className="text-xs font-medium">Authenticator code
                              <input className="mt-1 block w-36 rounded-md border border-slate-300 px-2 py-1.5 font-mono tracking-widest" value={repaymentOtp} onChange={(event) => setRepaymentOtp(event.target.value)} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
                            </label>
                            <button disabled={busy} className="rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm repayment</button>
                          </form>
                        ) : (
                          <button type="button" disabled={busy} onClick={() => setRepayingId(repayment.id)} className="rounded-md border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900">Pay next installment</button>
                        )
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        ))}
        {!loans.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">No loan applications yet.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
