import Link from "next/link";
import { RegistrationForm } from "@/components/auth/registration-form";
import { siteConfig } from "@/config/site";

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link className="text-sm font-semibold text-emerald-800" href="/">← {siteConfig.brand}</Link>
        <p className="mt-8 text-sm font-semibold uppercase tracking-wide text-emerald-800">Demo registration</p>
        <h1 className="mt-2 text-3xl font-bold">Create a customer account</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Use fictional details only. Your profile enters the demo identity-review queue, and authenticator setup is required before sign-in.</p>
        <div className="mt-6"><RegistrationForm /></div>
        <p className="mt-6 text-center text-sm text-slate-600">Already registered? <Link className="font-semibold text-emerald-800 underline underline-offset-4" href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
