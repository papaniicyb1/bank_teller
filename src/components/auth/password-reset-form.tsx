"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

function getErrorMessage(result: unknown, fallback: string): string {
  return result && typeof result === "object" && "error" in result
    ? String(result.error)
    : fallback;
}

export function PasswordResetForm() {
  const router = useRouter();
  const [step, setStep] = useState<"verify" | "complete">("verify");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const exchangedEmailToken = useRef(false);

  useEffect(() => {
    if (exchangedEmailToken.current) return;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) return;

    exchangedEmailToken.current = true;
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

    void Promise.resolve().then(async () => {
      setBusy(true);
      setNotice("Verifying your secure reset link…");
      try {
        const response = await fetch("/api/auth/reset-password/token/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          setNotice(getErrorMessage(result, "This reset link is invalid or expired."));
          return;
        }
        setStep("complete");
        setNotice("Email link verified. Enter a fresh authenticator code to finish the reset.");
      } catch {
        setNotice("Password reset is temporarily unavailable. Try again later.");
      } finally {
        setBusy(false);
      }
    });
  }, []);

  async function verifyIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/reset-password/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), otp: form.get("otp") }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setNotice(getErrorMessage(result, "The account or authenticator code could not be verified."));
        return;
      }
      const emailSent = result && typeof result === "object" && "emailSent" in result && result.emailSent === true;
      if (emailSent) {
        setNotice("If the account and authenticator code are valid, a reset link has been emailed. The link expires in 10 minutes.");
      } else {
        setStep("complete");
        setNotice("Verification complete. Enter your authenticator code again to finish the reset.");
      }
    } catch {
      setNotice("Password reset is temporarily unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  async function completeReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: form.get("otp"), password: form.get("password") }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setNotice(getErrorMessage(result, "Password reset could not be completed."));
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
    <div className="space-y-4">
      <p className="rounded-lg bg-amber-50 p-3 text-sm leading-5 text-amber-950">
        If you lost access to your authenticator, this demo cannot verify your identity or restore that authenticator.
        Do not enter real account details.
      </p>
      <p className="rounded-lg bg-slate-50 p-3 text-sm leading-5 text-slate-700">
        Reset email addresses and links are processed by Resend when delivery is configured. Use fictional demo data only.
      </p>
      {step === "verify" ? (
        <form className="space-y-4" onSubmit={verifyIdentity}>
          <label className="block text-sm font-medium">Demo email
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>
          <label className="block text-sm font-medium">Authenticator code
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          </label>
          {notice && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}
          <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
            {busy ? "Verifying…" : "Verify account"}
          </button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={completeReset}>
          <label className="block text-sm font-medium">Fresh authenticator code
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          </label>
          <label className="block text-sm font-medium">New password
            <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
            <span className="mt-1 block text-xs font-normal text-slate-500">12–72 characters with uppercase, lowercase and a number.</span>
          </label>
          {notice && <p role={notice.startsWith("Email link verified") || notice.startsWith("Verification complete") ? "status" : "alert"} className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}
          <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
            {busy ? "Resetting…" : "Reset password"}
          </button>
          <button className="w-full text-sm font-semibold text-emerald-800 underline" type="button" onClick={() => { setStep("verify"); setNotice(""); }}>
            Start over
          </button>
        </form>
      )}
      <p className="text-center text-sm text-slate-600">
        Remembered it? <Link href="/login" className="font-semibold text-emerald-800 underline">Sign in</Link>
      </p>
    </div>
  );
}
