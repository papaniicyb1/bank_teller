"use client";

import { useRef, useState, type FormEvent } from "react";
import { formatMinorUnits } from "@/lib/money";

type Receipt = { reference: string; amountMinorUnits: number; status: string };

export function TellerOperationForm({ accountNumber }: { accountNumber: string }) {
  const [operation, setOperation] = useState<"deposit" | "withdrawal">("deposit");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const amount = String(form.get("amount") ?? "");
    const fingerprint = JSON.stringify([operation, accountNumber, amount]);
    const previousRequest = idempotencyRef.current;
    const idempotencyKey =
      previousRequest && previousRequest.fingerprint === fingerprint
        ? previousRequest.key
        : crypto.randomUUID();
    idempotencyRef.current = { fingerprint, key: idempotencyKey };

    setSubmitting(true);
    setReceipt(null);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/teller/${operation}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, amount, idempotencyKey }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        const error = result && typeof result === "object" && "error" in result ? String(result.error) : "The transaction could not be completed.";
        setMessage(error);
        return;
      }
      if (!("reference" in result) || !("amountMinorUnits" in result) || !("status" in result)) {
        setMessage("The transaction response was incomplete. Check the transaction log before retrying.");
        return;
      }
      setReceipt({
        reference: String(result.reference),
        amountMinorUnits: Number(result.amountMinorUnits),
        status: String(result.status),
      });
      idempotencyRef.current = null;
      formElement.reset();
    } catch {
      setMessage("The transaction service is unavailable. Check the transaction log before retrying.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {(["deposit", "withdrawal"] as const).map((value) => (
          <button
            key={value}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${operation === value ? "bg-emerald-800 text-white" : "bg-slate-100 text-slate-700"}`}
            type="button"
            aria-pressed={operation === value}
            onClick={() => {
              setOperation(value);
              idempotencyRef.current = null;
              setReceipt(null);
              setMessage("");
            }}
          >
            {value === "deposit" ? "Deposit" : "Withdraw"}
          </button>
        ))}
      </div>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-medium">
          Amount (USD)
          <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" placeholder="0.00" maxLength={24} required />
        </label>
        {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
        <button className="rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={submitting}>{submitting ? "Processing…" : `Record ${operation}`}</button>
      </form>
      {receipt && (
        <p aria-live="polite" className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-950">
          {receipt.status.toLowerCase()}: {formatMinorUnits(receipt.amountMinorUnits)} · Reference <span className="font-mono">{receipt.reference}</span>
        </p>
      )}
    </div>
  );
}
