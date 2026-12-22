"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { formatMinorUnits, parseUsdToMinorUnits } from "@/lib/money";

type Goal = {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  status: string;
  createdAt: string;
};

export function SavingsGoalWorkspace({
  accounts,
  goals,
}: {
  accounts: { number: string; product: string }[];
  goals: Goal[];
}) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [fundingId, setFundingId] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const requestKeyRef = useRef<string | null>(null);

  async function createGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const targetAmount = String(form.get("targetAmount") ?? "");
      parseUsdToMinorUnits(targetAmount);
      const response = await fetch("/api/portal/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          targetAmount,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The savings goal could not be created.");
        return;
      }
      event.currentTarget.reset();
      setNotice("Savings goal created.");
      router.refresh();
    } catch {
      setNotice("Enter a valid target amount with at most two decimals.");
    } finally {
      setBusy(false);
    }
  }

  async function fundGoal(event: FormEvent<HTMLFormElement>, goalId: string) {
    event.preventDefault();
    setFundingId(goalId);
    setNotice("");
    const form = new FormData(event.currentTarget);
    const stableRequestKey = requestKeyRef.current ?? requestKey ?? crypto.randomUUID();
    requestKeyRef.current = stableRequestKey;
    setRequestKey(stableRequestKey);
    try {
      const response = await fetch(`/api/portal/goals/${goalId}/fund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountNumber: String(form.get("accountNumber") ?? ""),
          amount: String(form.get("amount") ?? ""),
          otp: String(form.get("otp") ?? ""),
          requestKey: stableRequestKey,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The savings goal could not be funded.");
        return;
      }
      event.currentTarget.reset();
      setNotice(`Goal funded. Reference: ${result.reference}`);
      requestKeyRef.current = null;
      setRequestKey(null);
      router.refresh();
    } catch {
      setNotice("The service is unavailable. Retry with the same details to avoid a duplicate posting.");
    } finally {
      setFundingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Create a savings goal</h2>
        <form className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.5fr)_auto]" onSubmit={createGoal}>
          <label className="text-sm font-medium">
            Goal name
            <input name="name" minLength={2} maxLength={80} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="text-sm font-medium">
            Target (USD)
            <input name="targetAmount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <button type="submit" disabled={busy} className="self-end rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? "Creating…" : "Create goal"}
          </button>
        </form>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {goals.map((goal) => {
          const progress = goal.targetAmount > 0
            ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
            : 0;
          return (
            <article key={goal.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{goal.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{formatMinorUnits(goal.currentAmount)} of {formatMinorUnits(goal.targetAmount)}</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{progress}%</span>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-700" style={{ width: `${progress}%` }} />
              </div>
              {accounts.length ? (
                <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void fundGoal(event, goal.id)}>
                  <label className="text-sm font-medium">
                    Pay from
                    <select name="accountNumber" required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2">
                      {accounts.map((account) => <option key={account.number} value={account.number}>{account.product} · {account.number}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Amount (USD)
                    <input name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <label className="text-sm font-medium sm:col-span-2">
                    Authenticator code
                    <input name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-[0.3em]" />
                  </label>
                  <button type="submit" disabled={fundingId === goal.id} className="w-fit rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                    {fundingId === goal.id ? "Funding…" : "Fund goal"}
                  </button>
                </form>
              ) : (
                <p className="mt-4 text-sm text-slate-600">An active demo account is required to fund this goal.</p>
              )}
            </article>
          );
        })}
        {!goals.length && <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No savings goals yet.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
