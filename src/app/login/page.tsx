import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { siteConfig } from "@/config/site";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string; passwordReset?: string }>;
}) {
  const { registered, passwordReset } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link className="text-sm font-semibold text-emerald-800" href="/">← {siteConfig.brand}</Link>
        <p className="mt-8 text-sm font-semibold uppercase tracking-wide text-emerald-800">Customer portal</p>
        <h1 className="mt-2 text-3xl font-bold">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Use your demo email, password and authenticator code.</p>
        {registered === "1" && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Authenticator verified. You can now sign in.</p>}
        {passwordReset === "1" && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Password reset complete. Sign in with your new password and authenticator code.</p>}
        <div className="mt-6"><LoginForm destination="/portal" audience="customer" /></div>
        <p className="mt-4 text-center text-sm"><Link className="font-semibold text-emerald-800 underline underline-offset-4" href="/reset-password">Forgot password?</Link></p>
        <p className="mt-6 text-center text-sm text-slate-600">New to the demo? <Link className="font-semibold text-emerald-800 underline underline-offset-4" href="/register">Create a demo account</Link></p>
        <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">Do not use real banking credentials or personal information. This service is a demonstration only.</p>
      </section>
    </main>
  );
}
