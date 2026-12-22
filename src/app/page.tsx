import { SiteShell } from "@/components/public/site-shell";
import Link from "next/link";

export default function Home() {
  return (
    <SiteShell>
      <main>
        <section className="overflow-hidden bg-emerald-950 text-white">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">Simulated banking · Demo only</p>
              <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
                Banking experiences designed around you.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-emerald-50/80">
                Explore simple account concepts, plan with example tools and see how a modern digital banking experience could work.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link className="rounded-lg bg-emerald-400 px-5 py-3 font-semibold text-emerald-950 hover:bg-emerald-300" href="/personal">Explore accounts</Link>
                <Link className="rounded-lg border border-white/30 px-5 py-3 font-semibold text-white hover:bg-white/10" href="/open-account">How opening works</Link>
              </div>
            </div>
            <div className="rounded-3xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between">
                <p className="font-semibold">Your demo overview</p>
                <span className="rounded-full bg-emerald-300/15 px-3 py-1 text-xs text-emerald-100">SIMULATED</span>
              </div>
              <p className="mt-8 text-sm text-emerald-100/70">Example total balance</p>
              <p className="mt-1 text-4xl font-bold">GHS 0.00</p>
              <div className="mt-8 grid grid-cols-2 gap-3">
                <Link className="rounded-xl bg-white px-4 py-4 text-sm font-semibold text-slate-900 hover:bg-emerald-50" href="/portal">Customer portal <span className="mt-1 block text-xs font-normal text-slate-500">Explore the dashboard</span></Link>
                <Link className="rounded-xl bg-white/10 px-4 py-4 text-sm font-semibold text-white hover:bg-white/15" href="/admin">Staff demo <span className="mt-1 block text-xs font-normal text-emerald-100/70">Admin area preview</span></Link>
              </div>
              <p className="mt-4 text-xs leading-5 text-emerald-100/60">This prototype does not hold deposits or perform real transactions.</p>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Explore</p><h2 className="mt-2 text-3xl font-bold">Banking for every stage</h2></div>
            <Link className="text-sm font-semibold text-emerald-800 underline underline-offset-4" href="/personal">Compare account concepts</Link>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Personal", "Savings and everyday account concepts", "/personal"],
              ["Business", "Explore tools for managing business activity", "/business"],
              ["Loans", "Estimate example repayments", "/loans"],
              ["Cards", "Preview digital card controls", "/cards"],
            ].map(([title, description, href]) => (
              <Link key={href} href={href} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                <span className="mt-5 inline-block text-sm font-semibold text-emerald-800">Explore →</span>
              </Link>
            ))}
          </div>
        </section>
        <section className="bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 md:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Digital banking</p>
              <h2 className="mt-2 text-3xl font-bold">Everyday tools, in one place</h2>
              <p className="mt-4 leading-7 text-slate-600">View account concepts, explore secure sign-in guidance and learn how digital services can make routine tasks simpler.</p>
              <Link className="mt-6 inline-flex rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" href="/digital">Explore digital banking</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {["Account overview", "Payment concepts", "Helpful notifications", "Security guidance"].map((item) => <div key={item} className="rounded-xl bg-emerald-50 p-5 font-semibold text-emerald-950">{item}</div>)}
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="rounded-3xl bg-slate-900 p-7 text-white sm:p-10">
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-300">Stay informed</p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
              <div><h2 className="text-3xl font-bold">Knowledge for confident choices</h2><p className="mt-3 max-w-2xl text-slate-300">Browse practical security reminders and product-design stories from this demo.</p></div>
              <Link href="/news" className="rounded-lg border border-white/30 px-5 py-3 font-semibold hover:bg-white/10">Read demo news</Link>
            </div>
          </div>
        </section>
      </main>
    </SiteShell>
  );
}
