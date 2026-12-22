"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Enrollment = { secret: string; provisioningUri: string };

export function RegistrationForm() {
  const router = useRouter();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSubmitting(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      });
      setEmail(String(form.get("email") ?? ""));
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object" || !("secret" in result) || !("provisioningUri" in result)) {
        const error = result && typeof result === "object" && "error" in result ? String(result.error) : "Registration could not be completed.";
        setMessage(error);
        return;
      }
      setEnrollment({
        secret: String(result.secret),
        provisioningUri: String(result.provisioningUri),
      });
    } catch {
      setMessage("Registration is temporarily unavailable. Try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    setSubmitting(true);
    setMessage("");
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/verify-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          otp: form.get("otp"),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error = result && typeof result === "object" && "error" in result ? String(result.error) : "The code could not be verified.";
        setMessage(error);
        return;
      }
      router.push("/login?registered=1");
    } catch {
      setMessage("Verification is temporarily unavailable. Try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  if (enrollment) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
          <h2 className="font-bold">Add an authenticator app</h2>
          <p className="mt-2">In your authenticator app, add an account using the setup key below. Keep the key private; this demo cannot recover it for you.</p>
          <code className="mt-3 block break-all rounded bg-white p-3 font-mono text-base">{enrollment.secret}</code>
          <a className="mt-3 inline-block font-semibold underline underline-offset-4" href={enrollment.provisioningUri}>Open authenticator setup link</a>
        </div>
        <form className="space-y-4" onSubmit={verify}>
          <input type="hidden" name="email" value={email} />
          <label className="block text-sm font-medium">
            Six-digit authenticator code
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]" name="otp" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
          </label>
          {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
          <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={submitting}>Verify and activate</button>
        </form>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={submitRegistration}>
      <p className="rounded-lg bg-amber-50 p-3 text-sm leading-5 text-amber-950">
        Demo only: use fictional details and a unique password. Never use your real banking credentials or identity information.
      </p>
      <label className="block text-sm font-medium">Full name<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="fullName" autoComplete="off" required minLength={2} maxLength={100} /></label>
      <label className="block text-sm font-medium">Email address<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="email" type="email" autoComplete="off" required maxLength={254} /></label>
      <label className="block text-sm font-medium">Phone (international format)<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="phone" type="tel" placeholder="+233200000000" autoComplete="off" required /></label>
      <label className="block text-sm font-medium">Date of birth (fictional)<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="dateOfBirth" type="date" autoComplete="off" required /></label>
      <label className="block text-sm font-medium">Address (fictional)<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="address" autoComplete="off" required minLength={4} maxLength={240} /></label>
      <label className="block text-sm font-medium">Password<input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} /><span className="mt-1 block text-xs font-normal text-slate-500">12–72 characters with uppercase, lowercase and a number.</span></label>
      {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
      <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={submitting}>{submitting ? "Preparing account…" : "Continue to authenticator setup"}</button>
    </form>
  );
}
