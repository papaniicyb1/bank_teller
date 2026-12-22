"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type KycCustomer = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  status: string;
};

export function KycWorkspace({ customers }: { customers: KycCustomer[] }) {
  const router = useRouter();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);

  async function review(customerId: string, decision: "VERIFIED" | "REJECTED" | "QUERY") {
    setNotice("");
    setWorkingId(customerId);
    try {
      const response = await fetch("/api/admin/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          decision,
          reason: reasons[customerId] ?? "",
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The review could not be saved.");
        return;
      }
      setNotice(`Identity status updated to ${decision.toLowerCase()}.`);
      router.refresh();
    } catch {
      setNotice("The review could not be saved. Check your connection and try again.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500">{customers.length} awaiting review (maximum 100 shown)</p>
      {customers.map((customer) => (
        <article key={customer.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{customer.fullName}</h2>
              <p className="text-sm text-zinc-500">{customer.status.replaceAll("_", " ")}</p>
            </div>
            <span className="text-xs text-zinc-500">Fictional data only</span>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-zinc-500">Email</dt><dd>{customer.email}</dd></div>
            <div><dt className="text-zinc-500">Phone</dt><dd>{customer.phone}</dd></div>
            <div><dt className="text-zinc-500">Date of birth</dt><dd>{customer.dateOfBirth}</dd></div>
            <div><dt className="text-zinc-500">Address</dt><dd>{customer.address}</dd></div>
          </dl>
          <label className="mt-4 block text-sm font-medium">
            Review reason
            <textarea
              minLength={5}
              maxLength={500}
              required
              value={reasons[customer.id] ?? ""}
              onChange={(event) => setReasons((current) => ({ ...current, [customer.id]: event.target.value }))}
              className="mt-1 min-h-20 w-full rounded-md border border-zinc-300 px-3 py-2"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={workingId === customer.id} onClick={() => void review(customer.id, "VERIFIED")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Verify</button>
            <button type="button" disabled={workingId === customer.id} onClick={() => void review(customer.id, "QUERY")} className="rounded-md border border-amber-400 px-3 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50">Request more information</button>
            <button type="button" disabled={workingId === customer.id} onClick={() => void review(customer.id, "REJECTED")} className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Reject</button>
          </div>
        </article>
      ))}
      {!customers.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No identity reviews are waiting.</p>}
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
