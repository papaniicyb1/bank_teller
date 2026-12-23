import Link from "next/link";
import { PasswordResetForm } from "@/components/auth/password-reset-form";

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link className="text-sm font-semibold text-emerald-800" href="/login">← Back to sign in</Link>
        <p className="mt-8 text-sm font-semibold uppercase tracking-wide text-emerald-800">Account recovery</p>
        <h1 className="mt-2 text-3xl font-bold">Reset your password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Verify with your enrolled authenticator, then complete the reset with a second code. A short-lived token is stored in a secure, same-site cookie; no reset email or SMS is sent.
        </p>
        <div className="mt-6"><PasswordResetForm /></div>
      </section>
    </main>
  );
}
