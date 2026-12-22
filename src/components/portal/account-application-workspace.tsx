"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Product = { id: string; name: string; type: string };
type Branch = { id: string; name: string };
type Application = {
  id: string;
  reference: string;
  status: string;
  customerResponse: string | null;
  reviewNote: string | null;
  createdAt: string;
  product: { name: string; type: string };
  branch: { name: string };
  account: { number: string } | null;
};

export function AccountApplicationWorkspace({
  products,
  branches,
  applications,
  kycStatus,
}: {
  products: Product[];
  branches: Branch[];
  applications: Application[];
  kycStatus: string;
}) {
  const router = useRouter();
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const hasOpenApplication = applications.some((application) =>
    application.status === "PENDING" || application.status === "QUERY",
  );

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/portal/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, branchId }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The application could not be submitted.");
        return;
      }
      setNotice(`Application submitted. Reference: ${result.reference}`);
      router.refresh();
    } catch {
      setNotice("The application could not be submitted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function respond(applicationId: string) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: responses[applicationId] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Your response could not be submitted.");
        return;
      }
      setResponses((current) => ({ ...current, [applicationId]: "" }));
      setNotice("Your response was sent for review.");
      router.refresh();
    } catch {
      setNotice("Your response could not be submitted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submitApplication} className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Apply for an account</h2>
        <p className="mt-1 text-sm text-slate-600">Applications are for fictional demo profiles and create no real financial service.</p>
        {kycStatus !== "VERIFIED" && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Your identity review must be verified before you can apply. Current status: {kycStatus.toLowerCase()}.
          </p>
        )}
        {hasOpenApplication && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            You already have an application awaiting review. Respond to a query below if more information was requested.
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Account product
            <select required disabled={busy || kycStatus !== "VERIFIED" || hasOpenApplication || !products.length} value={productId} onChange={(event) => setProductId(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2">
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.type.replaceAll("_", " ").toLowerCase()})</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Branch
            <select required disabled={busy || kycStatus !== "VERIFIED" || hasOpenApplication || !branches.length} value={branchId} onChange={(event) => setBranchId(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2">
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        </div>
        <button disabled={busy || kycStatus !== "VERIFIED" || hasOpenApplication || !products.length || !branches.length} className="mt-4 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Submit account application
        </button>
      </form>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Application history</h2>
        {applications.map((application) => (
          <article key={application.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-semibold">{application.product.name}</h3>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{application.status.replaceAll("_", " ")}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Reference: <span className="font-mono">{application.reference}</span> · {application.branch.name} · Submitted {application.createdAt}</p>
            {application.account && <p className="mt-3 text-sm font-semibold text-emerald-800">Account opened: {application.account.number}</p>}
            {application.reviewNote && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Staff note: {application.reviewNote}</p>}
            {application.status === "QUERY" && (
              <div className="mt-4">
                <label className="block text-sm font-medium">
                  Your response
                  <textarea minLength={10} maxLength={500} required value={responses[application.id] ?? ""} onChange={(event) => setResponses((current) => ({ ...current, [application.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-slate-300 px-3 py-2" />
                </label>
                <button type="button" disabled={busy} onClick={() => void respond(application.id)} className="mt-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Send response</button>
              </div>
            )}
          </article>
        ))}
        {!applications.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">You have not submitted an account application.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
