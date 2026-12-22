import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { siteConfig } from "@/config/site";

export default function StaffLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8">
        <Link className="text-sm font-semibold text-emerald-800" href="/">← {siteConfig.brand}</Link>
        <p className="mt-8 text-sm font-semibold uppercase tracking-wide text-emerald-800">Staff access · Demo only</p>
        <h1 className="mt-2 text-3xl font-bold">Administration sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Staff access is role-restricted and requires a valid authenticator code.</p>
        <div className="mt-6"><LoginForm destination="/admin" audience="staff" /></div>
        <p className="mt-5 text-xs leading-5 text-slate-500">Do not enter real banking credentials. This is a simulated environment.</p>
      </section>
    </main>
  );
}
