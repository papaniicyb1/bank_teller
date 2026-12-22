"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatMinorUnits, parseUsdToMinorUnits } from "@/lib/money";

type PaymentType = "ELECTRICITY" | "WATER" | "AIRTIME" | "INTERNET";
type Account = { number: string; product: string };
type Payment = {
  id: string;
  type: PaymentType;
  accountReference: string;
  accountNumber: string;
  reference: string;
  amountMinorUnits: number;
  status: string;
  createdAt: string;
};
type Draft = {
  sourceAccountNumber: string;
  type: PaymentType;
  accountReference: string;
  amount: string;
};

const paymentLabels: Record<PaymentType, string> = {
  ELECTRICITY: "Electricity",
  WATER: "Water",
  AIRTIME: "Airtime",
  INTERNET: "Internet",
};

export function BillPaymentWorkspace({
  accountNumbers,
  payments,
}: {
  accountNumbers: Account[];
  payments: Payment[];
}) {
  const router = useRouter();
  const [review, setReview] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<{ reference: string; amountMinorUnits: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  function prepareReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setReceipt(null);
    const form = new FormData(event.currentTarget);
    const draft: Draft = {
      sourceAccountNumber: String(form.get("sourceAccountNumber") ?? ""),
      type: String(form.get("type") ?? "") as PaymentType,
      accountReference: String(form.get("accountReference") ?? "").trim(),
      amount: String(form.get("amount") ?? ""),
    };
    try {
      if (parseUsdToMinorUnits(draft.amount) === 0) {
        setMessage("Payment amount must be greater than zero.");
        return;
      }
    } catch {
      setMessage("Enter a valid USD amount with at most two decimals.");
      return;
    }
    setReview(draft);
  }

  async function authorizePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review) return;
    setSubmitting(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const fingerprint = JSON.stringify([
      review.sourceAccountNumber,
      review.type,
      review.accountReference,
      review.amount,
    ]);
    const previous = idempotencyRef.current;
    const idempotencyKey = previous?.fingerprint === fingerprint ? previous.key : crypto.randomUUID();
    idempotencyRef.current = { fingerprint, key: idempotencyKey };

    try {
      const response = await fetch("/api/portal/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...review, otp: String(form.get("otp") ?? ""), idempotencyKey }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        setMessage(result && typeof result === "object" && "error" in result
          ? String(result.error)
          : "The simulated payment could not be completed.");
        return;
      }
      if (!("reference" in result) || !("amountMinorUnits" in result)) {
        setMessage("The payment response was incomplete. Check your payment history before retrying.");
        return;
      }
      setReceipt({ reference: String(result.reference), amountMinorUnits: Number(result.amountMinorUnits) });
      idempotencyRef.current = null;
      setReview(null);
      router.refresh();
    } catch {
      setMessage("The payment service is unavailable. Check your payment history before trying again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Make a simulated payment</h2>
        {accountNumbers.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">You need an active demo account before making a payment.</p>
        ) : review ? (
          <div className="mt-4 space-y-4">
            <dl className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-4"><dt>Category</dt><dd className="font-semibold">{paymentLabels[review.type]}</dd></div>
              <div className="flex justify-between gap-4"><dt>Account reference</dt><dd className="font-mono">{review.accountReference}</dd></div>
              <div className="flex justify-between gap-4"><dt>Pay from</dt><dd className="font-mono">{review.sourceAccountNumber}</dd></div>
              <div className="flex justify-between gap-4 border-t pt-2"><dt className="font-semibold">Amount</dt><dd className="font-bold">{formatMinorUnits(parseUsdToMinorUnits(review.amount))}</dd></div>
            </dl>
            <p className="text-sm text-slate-600">Enter your current authenticator code to post this simulated ledger payment. No external biller will be paid.</p>
            <form className="space-y-3" onSubmit={authorizePayment}>
              <label className="block text-sm font-medium">
                Authenticator code
                <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-[0.3em]" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
              </label>
              {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
              <div className="flex flex-wrap gap-3">
                <button className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-60" type="submit" disabled={submitting}>{submitting ? "Processing…" : "Authorize demo payment"}</button>
                <button className="rounded-lg border border-slate-300 px-4 py-2 font-semibold" type="button" disabled={submitting} onClick={() => { setReview(null); idempotencyRef.current = null; }}>Change details</button>
              </div>
            </form>
          </div>
        ) : (
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={prepareReview}>
            <label className="text-sm font-medium">
              Pay from
              <select className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" name="sourceAccountNumber" required>
                {accountNumbers.map((account) => <option key={account.number} value={account.number}>{account.product} · {account.number}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Category
              <select className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" name="type">
                {Object.entries(paymentLabels).map(([type, label]) => <option key={type} value={type}>{label} (demo)</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Customer / meter reference
              <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" name="accountReference" minLength={2} maxLength={64} required />
            </label>
            <label className="text-sm font-medium">
              Amount (USD)
              <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" maxLength={24} placeholder="0.00" required />
            </label>
            {message && <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
            <button className="w-fit rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white sm:col-span-2" type="submit">Review simulated payment</button>
          </form>
        )}
        {receipt && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">Simulated payment posted: {formatMinorUnits(receipt.amountMinorUnits)} · Reference <span className="font-mono">{receipt.reference}</span>. No biller was contacted.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Payment history</h2>
        {payments.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="border-b text-slate-600"><tr><th className="py-2">Date</th><th>Category</th><th>Reference</th><th>Account</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
              <tbody>{payments.map((payment) => (
                <tr key={payment.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-3">{new Date(payment.createdAt).toLocaleDateString()}</td>
                  <td>{paymentLabels[payment.type]}</td>
                  <td className="font-mono text-xs">{payment.reference}</td>
                  <td className="font-mono">{payment.accountNumber}</td>
                  <td className="text-right">{formatMinorUnits(payment.amountMinorUnits)}</td>
                  <td>{payment.status.toLowerCase()}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="mt-3 text-sm text-slate-600">No simulated bill payments recorded.</p>}
      </section>
    </div>
  );
}
