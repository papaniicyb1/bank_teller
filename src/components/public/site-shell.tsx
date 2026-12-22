import type { ReactNode } from "react";
import Link from "next/link";

const links = [
  ["Personal", "/personal"],
  ["Business", "/business"],
  ["Loans", "/loans"],
  ["Cards", "/cards"],
  ["Digital banking", "/digital"],
  ["Rates & fees", "/rates"],
  ["Branches", "/branches"],
  ["Help", "/help"],
] as const;

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="bg-emerald-950 px-4 py-2 text-center text-xs text-emerald-50">
        Demonstration only · Simulated balances · Not a real bank
      </div>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-4 py-4 sm:px-6">
          <Link href="/" className="shrink-0 text-lg font-extrabold tracking-tight text-emerald-900">
            Ghana Digital Bank
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-5 lg:flex">
            {links.map(([label, href]) => (
              <Link key={href} href={href} className="text-sm font-medium text-slate-600 transition hover:text-emerald-800">
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Log in
            </Link>
            <Link href="/open-account" className="rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900 sm:px-4">
              Open account
            </Link>
          </div>
        </div>
        <nav aria-label="Mobile navigation" className="flex gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2 lg:hidden">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
              {label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
      <footer className="bg-slate-950 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <Link href="/" className="text-lg font-bold text-white">Ghana Digital Bank</Link>
            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-400">
              A software demonstration using fictional customers and simulated money. It does not provide banking or financial services.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-white">Explore</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <Link href="/about">About us</Link><Link href="/news">News</Link>
              <Link href="/branches">Branches</Link><Link href="/contact">Contact</Link>
              <Link href="/help">Help centre</Link><Link href="/security">Security</Link>
            </div>
          </div>
          <div>
            <h2 className="font-semibold text-white">Legal</h2>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/security">Security</Link>
            </div>
          </div>
        </div>
        <p className="border-t border-white/10 px-4 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Ghana Digital Bank · Demo environment only
        </p>
      </footer>
    </div>
  );
}
