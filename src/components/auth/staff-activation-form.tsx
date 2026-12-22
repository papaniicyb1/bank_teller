"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function StaffActivationForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/verify-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), otp: form.get("otp") }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The authenticator code could not be verified.");
        return;
      }
      router.push("/admin/login?activated=1");
    } catch {
      setNotice("Activation could not be completed. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={activate} className="space-y-4">
      <label className="block text-sm font-medium">Staff email
        <input required type="email" name="email" autoComplete="email" className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" />
      </label>
      <label className="block text-sm font-medium">Six-digit authenticator code
        <input required name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 font-mono tracking-widest" />
      </label>
      <p className="text-xs text-slate-600">Scan the one-time setup URI provided by your administrator first. Access remains disabled until this check succeeds.</p>
      {notice && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{notice}</p>}
      <button disabled={busy} className="w-full rounded-md bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Verify and activate</button>
    </form>
  );
}
