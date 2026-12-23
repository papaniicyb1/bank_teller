"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";

export function LoginForm({
  destination,
  audience,
}: {
  destination: string;
  audience: "customer" | "staff";
}) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    const form = new FormData(event.currentTarget);

    try {
      const result = await signIn("credentials", {
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
        otp: String(form.get("otp") ?? ""),
        redirect: false,
        redirectTo: destination,
      });

      if (result?.error || !result?.url) {
        setMessage("Sign-in failed. Check your details and authenticator code.");
        return;
      }

      window.location.assign(result.url);
    } catch {
      setMessage("Sign-in is temporarily unavailable. Try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="block text-sm font-medium">
        Email address
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="password" type="password" autoComplete="current-password" required maxLength={72} />
      </label>
      <label className="block text-sm font-medium">
        Six-digit authenticator or recovery code
        <input className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-wider" name="otp" type="text" inputMode="text" autoComplete="one-time-code" pattern="[0-9]{6}|[A-Fa-f0-9]{24}|[A-Fa-f0-9]{8}(-[A-Fa-f0-9]{8}){2}" maxLength={26} required />
        <span className="mt-1 block text-xs font-normal text-slate-500">Recovery codes work once. Using one creates a sign-in history entry.</span>
      </label>
      {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
      <button className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>
        {submitting ? "Signing in…" : audience === "staff" ? "Sign in to staff area" : "Sign in"}
      </button>
    </form>
  );
}
