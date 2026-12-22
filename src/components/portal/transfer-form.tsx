"use client";

import { useRef, useState, type FormEvent } from "react";
import { formatMinorUnits, parseUsdToMinorUnits } from "@/lib/money";

type Receipt = { reference: string; amountMinorUnits: number; status: string };
type TransferDraft = {
  sourceAccountNumber: string;
  destinationAccountNumber: string;
  amount: string;
};

export function TransferForm({
  accountNumbers,
  beneficiaries = [],
}: {
  accountNumbers: string[];
  beneficiaries?: { name: string; bank: string; accountNumber: string }[];
}) {
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [review, setReview] = useState<TransferDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  function prepareReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setReceipt(null);
    const form = new FormData(event.currentTarget);
    const draft = {
      sourceAccountNumber: String(form.get("sourceAccountNumber") ?? ""),
      destinationAccountNumber: String(form.get("destinationAccountNumber") ?? ""),
      amount: String(form.get("amount") ?? ""),
    };

    try {
      const amountMinorUnits = parseUsdToMinorUnits(draft.amount);
      if (amountMinorUnits === 0) {
        setMessage("Transfer amount must be greater than zero.");
        return;
      }
    } catch {
      setMessage("Enter a valid USD amount with at most two decimals.");
      return;
    }

    setReview(draft);
  }

  async function authorizeTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review) return;
    setSubmitting(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const otp = String(form.get("otp") ?? "");
    const fingerprint = JSON.stringify([
      review.sourceAccountNumber,
      review.destinationAccountNumber,
      review.amount,
    ]);
    const previousRequest = idempotencyRef.current;
    const idempotencyKey =
      previousRequest && previousRequest.fingerprint === fingerprint
        ? previousRequest.key
        : crypto.randomUUID();
    idempotencyRef.current = { fingerprint, key: idempotencyKey };

    try {
      const response = await fetch("/api/portal/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...review, otp, idempotencyKey }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        const error = result && typeof result === "object" && "error" in result ? String(result.error) : "The transfer could not be completed.";
        setMessage(error);
        return;
      }
      if (!("reference" in result) || !("amountMinorUnits" in result) || !("status" in result)) {
        setMessage("The transfer response was incomplete. Check your transactions before retrying.");
        return;
      }
      setReceipt({
        reference: String(result.reference),
        amountMinorUnits: Number(result.amountMinorUnits),
        status: String(result.status),
      });
      idempotencyRef.current = null;
      setReview(null);
    } catch {
      setMessage("The transfer service is unavailable. Check your transactions before trying again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {accountNumbers.length === 0 ? (
        <p className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          You do not have an active demo account to transfer from. Accounts are created through the bank demo’s account-opening process.
        </p>
      ) : review ? (
        <section aria-labelledby="transfer-review-title" className="space-y-5">
          <div className="rounded-xl bg-slate-50 p-5">
            <h2 id="transfer-review-title" className="text-lg font-bold">Review transfer details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-slate-600">From account</dt><dd className="font-mono font-semibold">{review.sourceAccountNumber}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-600">Destination account</dt><dd className="font-mono font-semibold">{review.destinationAccountNumber}</dd></div>
              <div className="flex justify-between gap-4 border-t border-slate-200 pt-3"><dt className="font-semibold">Amount</dt><dd className="font-bold">{formatMinorUnits(parseUsdToMinorUnits(review.amount))}</dd></div>
            </dl>
          </div>
          <p className="text-sm leading-6 text-slate-600">Confirm the destination and amount. Enter a current authenticator code to authorize this simulated transfer.</p>
          <form className="space-y-4" onSubmit={authorizeTransfer}>
            <label className="block text-sm font-medium">
              Current authenticator code
              <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
            </label>
            {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
            <div className="flex flex-wrap gap-3">
              <button className="rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={submitting}>{submitting ? "Processing…" : "Confirm and authorize"}</button>
              <button className="rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-700" type="button" disabled={submitting} onClick={() => { setReview(null); idempotencyRef.current = null; setMessage(""); }}>Change details</button>
            </div>
          </form>
        </section>
      ) : (
        <form className="space-y-4" onSubmit={prepareReview}>
          <label className="block text-sm font-medium">
            From account
            <select className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="sourceAccountNumber" required>
              {accountNumbers.map((number) => <option key={number} value={number}>{number}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Destination account number
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="destinationAccountNumber" inputMode="numeric" pattern="[0-9]{6,20}" list="saved-beneficiaries" required />
            <datalist id="saved-beneficiaries">
              {beneficiaries.map((beneficiary) => (
                <option key={beneficiary.accountNumber} value={beneficiary.accountNumber} label={`${beneficiary.name} · ${beneficiary.bank}`} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm font-medium">
            Amount (USD)
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" placeholder="0.00" maxLength={24} required />
          </label>
          <p className="text-xs leading-5 text-slate-500">Transfers are simulated. You will review the details before authorizing.</p>
          {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
          <button className="rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" type="submit">Review transfer</button>
        </form>
      )}
      {receipt && (
        <section aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <h2 className="font-bold text-emerald-950">Transfer {receipt.status.toLowerCase()}</h2>
          <p className="mt-2 text-sm text-emerald-950">{formatMinorUnits(receipt.amountMinorUnits)} · Reference <span className="font-mono">{receipt.reference}</span></p>
        </section>
      )}
    </div>
  );
}
