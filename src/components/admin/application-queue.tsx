"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Application = {
  id: string;
  reference: string;
  status: string;
  product: string;
  productType: string;
  branch: string;
  customerName: string;
  email: string;
  phone: string;
  kycStatus: string;
  customerResponse: string | null;
  reviewNote: string | null;
  createdAt: string;
};

export function ApplicationQueue({ applications }: { applications: Application[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);

  async function decide(id: string, decision: "APPROVE" | "REJECT" | "QUERY") {
    setNotice("");
    setWorkingId(id);
    try {
      const response = await fetch(`/api/admin/applications/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The application could not be updated.");
        return;
      }
      setNotice(decision === "APPROVE" ? "The application was approved and an account was opened." : `Application marked ${decision.toLowerCase()}.`);
      router.refresh();
    } catch {
      setNotice("The application could not be updated. Check your connection.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500">{applications.length} awaiting review (maximum 100 shown)</p>
      {applications.map((application) => (
        <article key={application.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <h2 className="font-semibold">{application.product} ({application.productType.replaceAll("_", " ").toLowerCase()})</h2>
              <p className="mt-1 font-mono text-xs text-zinc-500">{application.reference}</p>
            </div>
            <span className="text-sm text-zinc-500">{application.status}</span>
          </div>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-zinc-500">Applicant</dt><dd>{application.customerName}</dd></div>
            <div><dt className="text-zinc-500">Contact</dt><dd>{application.email} · {application.phone}</dd></div>
            <div><dt className="text-zinc-500">Identity status</dt><dd>{application.kycStatus}</dd></div>
            <div><dt className="text-zinc-500">Branch / date</dt><dd>{application.branch} · {application.createdAt}</dd></div>
          </dl>
          {application.customerResponse && <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-950">Customer response: {application.customerResponse}</p>}
          {application.reviewNote && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Previous review: {application.reviewNote}</p>}
          <label className="mt-4 block text-sm font-medium">
            Decision note
            <textarea minLength={5} maxLength={500} required value={notes[application.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-zinc-300 px-3 py-2" />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={workingId === application.id || application.kycStatus !== "VERIFIED"} onClick={() => void decide(application.id, "APPROVE")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve and open account</button>
            <button type="button" disabled={workingId === application.id} onClick={() => void decide(application.id, "QUERY")} className="rounded-md border border-amber-400 px-3 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50">Request more information</button>
            <button type="button" disabled={workingId === application.id} onClick={() => void decide(application.id, "REJECT")} className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Reject</button>
          </div>
          {application.kycStatus !== "VERIFIED" && <p className="mt-2 text-xs text-amber-800">KYC must be verified before an account can be opened.</p>}
        </article>
      ))}
      {!applications.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No account applications are waiting.</p>}
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
