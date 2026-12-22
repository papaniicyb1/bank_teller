"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMinorUnits } from "@/lib/money";

type Loan = {
  id: string;
  amount: number;
  rate: number;
  term: number;
  status: string;
  recommendationNote: string | null;
  customer: { fullName: string; kycStatus: string; user: { email: string } };
  branch: { name: string };
  account: { number: string };
};

export function LoanQueue({ loans, role }: { loans: Loan[]; role: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  async function decide(id: string, decision: "RECOMMEND" | "APPROVE" | "REJECT") {
    setWorkingId(id);
    setNotice("");
    try {
      const response = await fetch(`/api/admin/loans/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The loan decision could not be saved.");
        return;
      }
      setNotice(`Loan application updated: ${result.status.toLowerCase()}.`);
      router.refresh();
    } catch {
      setNotice("The request failed. Check your connection.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {loans.map((loan) => (
        <article key={loan.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold">{formatMinorUnits(loan.amount)} for {loan.term} months · {loan.status.toLowerCase()}</h2>
            <span className="text-sm text-zinc-500">{loan.branch.name}</span>
          </div>
          <p className="mt-2 text-sm text-zinc-600">{loan.customer.fullName} · {loan.customer.user.email} · {loan.customer.kycStatus}</p>
          <p className="mt-1 text-sm text-zinc-600">Account {loan.account.number} · illustrative rate {loan.rate / 100}% p.a.</p>
          {loan.recommendationNote && <p className="mt-2 text-sm text-zinc-600">Recommendation: {loan.recommendationNote}</p>}
          <label className="mt-4 block text-sm font-medium">
            Review note
            <textarea minLength={5} maxLength={500} required value={notes[loan.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [loan.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-zinc-300 px-3 py-2" />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {(role === "LOAN_OFFICER" || role === "SUPER_ADMIN") && loan.status === "PENDING" && <button type="button" disabled={workingId === loan.id} onClick={() => void decide(loan.id, "RECOMMEND")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Recommend</button>}
            {(role === "BRANCH_MANAGER" || role === "SUPER_ADMIN") && loan.status === "RECOMMENDED" && (
              <button type="button" disabled={workingId === loan.id || loan.customer.kycStatus !== "VERIFIED"} onClick={() => void decide(loan.id, "APPROVE")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve with schedule</button>
            )}
            {(loan.status === "PENDING" || loan.status === "RECOMMENDED") && <button type="button" disabled={workingId === loan.id} onClick={() => void decide(loan.id, "REJECT")} className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Reject</button>}
          </div>
        </article>
      ))}
      {!loans.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No loan applications are awaiting your review.</p>}
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
