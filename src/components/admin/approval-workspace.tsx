"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type ApprovalItem = {
  id: string;
  requestType: string;
  targetId: string;
  accountNumber: string;
  beforeValue: unknown;
  afterValue: unknown;
  reason: string;
  makerEmail: string;
  makerRole: string;
  createdAt: string;
};

export function ApprovalWorkspace({
  canReview,
  approvals,
}: {
  canReview: boolean;
  approvals: ApprovalItem[];
}) {
  const router = useRouter();
  const [accountNumber, setAccountNumber] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "FROZEN">("FROZEN");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [workingId, setWorkingId] = useState<string | null>(null);

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, status, reason }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The request could not be submitted.");
        return;
      }
      setAccountNumber("");
      setReason("");
      setNotice("Approval request submitted.");
      router.refresh();
    } catch {
      setNotice("The request could not be submitted. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(id: string, decision: "APPROVE" | "REJECT") {
    setNotice("");
    setWorkingId(id);
    try {
      const response = await fetch(`/api/admin/approvals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: decisionNotes[id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The decision could not be recorded.");
        return;
      }
      setNotice(`Request ${decision === "APPROVE" ? "approved" : "rejected"}.`);
      router.refresh();
    } catch {
      setNotice("The decision could not be recorded. Check your connection and try again.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
      <form onSubmit={submitRequest} className="h-fit space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Request account status change</h2>
        <label className="block text-sm font-medium">
          Account number
          <input
            required
            inputMode="numeric"
            pattern="[0-9]{6,20}"
            value={accountNumber}
            onChange={(event) => setAccountNumber(event.target.value)}
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm font-medium">
          Requested status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as "ACTIVE" | "FROZEN")}
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
          >
            <option value="FROZEN">Freeze account</option>
            <option value="ACTIVE">Unfreeze account</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Reason
          <textarea
            required
            minLength={10}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 min-h-24 w-full rounded-md border border-zinc-300 px-3 py-2"
          />
        </label>
        <button
          disabled={busy}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Submitting..." : "Submit for approval"}
        </button>
      </form>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Pending requests</h2>
          <p className="text-sm text-zinc-500">
            {canReview ? `${approvals.length} awaiting review` : "Only managers can view and decide requests."}
          </p>
        </div>
        {canReview && approvals.length === 0 && (
          <p className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
            There are no pending requests.
          </p>
        )}
        {canReview && approvals.map((approval) => (
          <article key={approval.id} className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-semibold">Account status change</h3>
              <span className="text-sm text-zinc-500">{approval.createdAt}</span>
            </div>
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-zinc-500">Account</dt><dd>{approval.accountNumber}</dd></div>
              <div><dt className="text-zinc-500">Requested by</dt><dd>{approval.makerEmail} ({approval.makerRole.replaceAll("_", " ")})</dd></div>
              <div><dt className="text-zinc-500">Status change</dt><dd>{String(approval.beforeValue)} to {String(approval.afterValue)}</dd></div>
              <div><dt className="text-zinc-500">Reason</dt><dd>{approval.reason}</dd></div>
            </dl>
            <label className="mt-4 block text-sm font-medium">
              Decision note
              <input
                required
                minLength={5}
                maxLength={500}
                value={decisionNotes[approval.id] ?? ""}
                onChange={(event) => setDecisionNotes((current) => ({ ...current, [approval.id]: event.target.value }))}
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
              />
            </label>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={workingId === approval.id}
                onClick={() => void decide(approval.id, "APPROVE")}
                className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={workingId === approval.id}
                onClick={() => void decide(approval.id, "REJECT")}
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          </article>
        ))}
      </section>
      {notice && <p role="status" className="lg:col-span-2 text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
