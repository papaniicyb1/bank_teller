"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Beneficiary = {
  id: string;
  name: string;
  bank: string;
  accountNumber: string;
  createdAt: string;
};

export function BeneficiaryWorkspace({ beneficiaries }: { beneficiaries: Beneficiary[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function addBeneficiary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/portal/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          accountNumber: String(form.get("accountNumber") ?? ""),
          otp: String(form.get("otp") ?? ""),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setNotice(result && typeof result === "object" && "error" in result
          ? String(result.error)
          : "The beneficiary could not be saved.");
        return;
      }
      formElement.reset();
      setNotice("Demo beneficiary verified and saved.");
      router.refresh();
    } catch {
      setNotice("The beneficiary could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function removeBeneficiary(id: string) {
    if (!window.confirm("Remove this saved demo beneficiary?")) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/beneficiaries/${encodeURIComponent(id)}`, { method: "DELETE" });
      const result: unknown = await response.json();
      if (!response.ok) {
        setNotice(result && typeof result === "object" && "error" in result
          ? String(result.error)
          : "The beneficiary could not be removed.");
        return;
      }
      setNotice("Beneficiary removed.");
      router.refresh();
    } catch {
      setNotice("The beneficiary could not be removed. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={addBeneficiary} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Add a demo beneficiary</h2>
        <label className="text-sm font-medium">Nickname
          <input name="name" minLength={2} maxLength={60} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Active demo account number
          <input name="accountNumber" inputMode="numeric" pattern="[0-9]{6,20}" required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
        </label>
        <label className="text-sm font-medium">Authenticator code
          <input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-[0.3em]" />
        </label>
        <button type="submit" disabled={busy} className="w-fit rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50">
          Verify and save
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Saved beneficiaries</h2>
        {beneficiaries.map((beneficiary) => (
          <article key={beneficiary.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="font-semibold">{beneficiary.name}</h3>
              <p className="mt-1 text-sm text-slate-600">{beneficiary.bank} · <span className="font-mono">{beneficiary.accountNumber}</span></p>
              <p className="mt-1 text-xs text-slate-500">OTP-verified {new Date(beneficiary.createdAt).toLocaleDateString()}</p>
            </div>
            <button type="button" disabled={busy} onClick={() => void removeBeneficiary(beneficiary.id)} className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">
              Remove
            </button>
          </article>
        ))}
        {!beneficiaries.length && <p className="rounded-lg bg-white p-4 text-sm text-slate-600">No saved demo beneficiaries.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}