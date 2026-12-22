"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function PasswordResetForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          otp: form.get("otp"),
          password: form.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Password reset could not be completed.");
        return;
      }
      router.push("/login?passwordReset=1");
    } catch {
      setNotice("Password reset is temporarily unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <p className="rounded-lg bg-amber-50 p-3 text-sm leading-5 text-amber-950">
        If you lost access to your authenticator, this demo cannot verify your identity or restore that authenticator.
        Do not enter real account details.
      </p>
      <label className="block text-sm font-medium">Demo email
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="email" type="email" autoComplete="email" maxLength={254} required />
      </label>
      <label className="block text-sm font-medium">Authenticator code
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
      </label>
      <label className="block text-sm font-medium">New password
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
        <span className="mt-1 block text-xs font-normal text-slate-500">12–72 characters with uppercase, lowercase and a number.</span>
      </label>
      {notice && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{notice}</p>}
      <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
        {busy ? "Verifying…" : "Verify and reset password"}
      </button>
      <p className="text-center text-sm text-slate-600">Remembered it? <Link href="/login" className="font-semibold text-emerald-800 underline">Sign in</Link></p>
    </form>
  );
}
