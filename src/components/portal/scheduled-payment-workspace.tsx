"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { formatMinorUnits, parseUsdToMinorUnits } from "@/lib/money";

type PaymentType = "ELECTRICITY" | "WATER" | "AIRTIME" | "INTERNET";
type Frequency = "ONCE" | "MONTHLY";
type Account = { number: string; product: string };
type Schedule = {
  id: string;
  accountNumber: string;
  type: PaymentType;
  accountReference: string;
  amount: number;
  frequency: Frequency;
  nextRunAt: string;
  lastRunAt: string | null;
  remainingRuns: number;
  lastError: string | null;
  status: string;
};
type Draft = {
  accountNumber: string;
  type: PaymentType;
  accountReference: string;
  amount: string;
  frequency: Frequency;
  firstRunDate: string;
};

const categories: Record<PaymentType, string> = {
  ELECTRICITY: "Electricity",
  WATER: "Water",
  AIRTIME: "Airtime",
  INTERNET: "Internet",
};

function dateInputValue(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function ScheduledPaymentWorkspace({
  accounts,
  schedules,
  processorConfigured,
}: {
  accounts: Account[];
  schedules: Schedule[];
  processorConfigured: boolean;
}) {
  const router = useRouter();
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const firstAllowedDate = dateInputValue(tomorrow);
  const [review, setReview] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyScheduleId, setBusyScheduleId] = useState("");
  const requestKeyRef = useRef<string | null>(null);

  function prepareReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    const form = new FormData(event.currentTarget);
    const draft: Draft = {
      accountNumber: String(form.get("accountNumber") ?? ""),
      type: String(form.get("type") ?? "") as PaymentType,
      accountReference: String(form.get("accountReference") ?? "").trim(),
      amount: String(form.get("amount") ?? ""),
      frequency: String(form.get("frequency") ?? "") as Frequency,
      firstRunDate: String(form.get("firstRunDate") ?? ""),
    };
    try {
      if (parseUsdToMinorUnits(draft.amount) === 0) {
        setNotice("Payment amount must be greater than zero.");
        return;
      }
    } catch {
      setNotice("Enter a valid USD amount with at most two decimals.");
      return;
    }
    setReview(draft);
    setRequestKey(crypto.randomUUID());
    requestKeyRef.current = null;
  }

  async function createSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review) return;
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    const stableRequestKey = requestKeyRef.current ?? requestKey;
    if (!stableRequestKey) {
      setNotice("The schedule request could not be prepared. Review the details again.");
      setBusy(false);
      return;
    }
    requestKeyRef.current = stableRequestKey;
    try {
      const response = await fetch("/api/portal/scheduled-payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...review,
          otp: String(form.get("otp") ?? ""),
          requestKey: stableRequestKey,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        setNotice(result && typeof result === "object" && "error" in result
          ? String(result.error)
          : "The schedule could not be created.");
        return;
      }
      setNotice("Simulated payment schedule created. No external biller will be paid.");
      setReview(null);
      setRequestKey(null);
      requestKeyRef.current = null;
      router.refresh();
    } catch {
      setNotice("The service is unavailable. Retry with the same details to avoid creating a duplicate schedule.");
    } finally {
      setBusy(false);
    }
  }

  async function updateSchedule(id: string, action: "PAUSE" | "RESUME" | "CANCEL") {
    setBusyScheduleId(id);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/scheduled-payments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The schedule could not be updated.");
        return;
      }
      setNotice(`Scheduled payment ${action.toLowerCase()}d.`);
      router.refresh();
    } catch {
      setNotice("The schedule could not be updated. Check your connection.");
    } finally {
      setBusyScheduleId("");
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Create a schedule</h2>
        {!processorConfigured && (
          <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            Scheduled processing is disabled until the operator configures a trusted scheduler and its secret.
            Schedules created now will not run automatically.
          </p>
        )}
        {accounts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">An active demo account is required to create a schedule.</p>
        ) : review ? (
          <div className="mt-4 space-y-4">
            <dl className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-4"><dt>Category</dt><dd className="font-semibold">{categories[review.type]}</dd></div>
              <div className="flex justify-between gap-4"><dt>Payee reference</dt><dd className="font-mono">{review.accountReference}</dd></div>
              <div className="flex justify-between gap-4"><dt>From account</dt><dd className="font-mono">{review.accountNumber}</dd></div>
              <div className="flex justify-between gap-4"><dt>First payment date</dt><dd>{review.firstRunDate}</dd></div>
              <div className="flex justify-between gap-4"><dt>Frequency</dt><dd>{review.frequency === "MONTHLY" ? "Monthly, up to 12 payments" : "Once"}</dd></div>
              <div className="flex justify-between gap-4 border-t pt-2"><dt className="font-semibold">Each payment</dt><dd className="font-bold">{formatMinorUnits(parseUsdToMinorUnits(review.amount))}</dd></div>
            </dl>
            <p className="text-sm leading-6 text-slate-600">
              OTP confirmation authorizes this future simulated instruction. Each occurrence only posts
              an internal ledger transaction; it does not pay an actual bill.
            </p>
            <form className="space-y-3" onSubmit={createSchedule}>
              <label className="block text-sm font-medium">
                Authenticator code
                <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-[0.3em]" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
              </label>
              <div className="flex flex-wrap gap-3">
                <button className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>{busy ? "Saving…" : "Authorize schedule"}</button>
                <button className="rounded-lg border border-slate-300 px-4 py-2 font-semibold" type="button" disabled={busy} onClick={() => { setReview(null); setRequestKey(null); requestKeyRef.current = null; }}>Change details</button>
              </div>
            </form>
          </div>
        ) : (
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={prepareReview}>
            <label className="text-sm font-medium">Pay from
              <select name="accountNumber" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" required>
                {accounts.map((account) => <option key={account.number} value={account.number}>{account.product} · {account.number}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Category
              <select name="type" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2">
                {Object.entries(categories).map(([type, label]) => <option key={type} value={type}>{label} (demo)</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Customer / meter reference
              <input name="accountReference" minLength={2} maxLength={64} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" required />
            </label>
            <label className="text-sm font-medium">Amount per payment (USD)
              <input name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" maxLength={24} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="0.00" required />
            </label>
            <label className="text-sm font-medium">Frequency
              <select name="frequency" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="ONCE">One time</option>
                <option value="MONTHLY">Monthly, up to 12 payments</option>
              </select>
            </label>
            <label className="text-sm font-medium">First payment date (UTC)
              <input name="firstRunDate" type="date" min={firstAllowedDate} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <button className="w-fit rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white sm:col-span-2" type="submit">Review schedule</button>
          </form>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Your schedules</h2>
        <div className="mt-4 space-y-3">
          {schedules.map((schedule) => (
            <article key={schedule.id} className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-semibold">{categories[schedule.type]} · {formatMinorUnits(schedule.amount)} {schedule.frequency === "MONTHLY" ? "/ month" : "once"}</h3>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{schedule.status.toLowerCase()}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">Account {schedule.accountNumber} · payee reference <span className="font-mono">{schedule.accountReference}</span></p>
              <p className="mt-1 text-sm text-slate-600">Next run: {schedule.status === "ACTIVE" ? new Date(schedule.nextRunAt).toLocaleDateString() : "—"} {schedule.lastRunAt ? `· Last attempt ${new Date(schedule.lastRunAt).toLocaleDateString()}` : ""} {schedule.frequency === "MONTHLY" ? `· ${schedule.remainingRuns} remaining` : ""}</p>
              {schedule.lastError && <p role="alert" className="mt-2 text-sm text-red-800">{schedule.lastError}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {schedule.status === "ACTIVE" && <button type="button" disabled={busyScheduleId === schedule.id} onClick={() => void updateSchedule(schedule.id, "PAUSE")} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold">Pause</button>}
                {schedule.status === "PAUSED" && <button type="button" disabled={busyScheduleId === schedule.id} onClick={() => void updateSchedule(schedule.id, "RESUME")} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold">Resume</button>}
                {["ACTIVE", "PAUSED"].includes(schedule.status) && <button type="button" disabled={busyScheduleId === schedule.id} onClick={() => void updateSchedule(schedule.id, "CANCEL")} className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-800">Cancel</button>}
              </div>
            </article>
          ))}
          {!schedules.length && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No scheduled payments.</p>}
        </div>
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
