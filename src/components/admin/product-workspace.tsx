"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatMinorUnits } from "@/lib/money";

type Product = {
  id: string;
  name: string;
  type: "SAVINGS" | "CURRENT" | "FIXED_DEPOSIT";
  interestRate: number;
  fees: number;
  minimumBalance: number;
};

export function ProductWorkspace({ products }: { products: Product[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          type: String(form.get("type") ?? ""),
          interestRatePercent: String(form.get("interestRatePercent") ?? ""),
          fees: String(form.get("fees") ?? ""),
          minimumBalance: String(form.get("minimumBalance") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The product could not be created.");
        return;
      }
      event.currentTarget.reset();
      setNotice("Account product created.");
      router.refresh();
    } catch {
      setNotice("The product could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
      <form className="h-fit space-y-4 rounded-xl border border-zinc-200 bg-white p-5" onSubmit={createProduct}>
        <h2 className="text-lg font-semibold">Create account product</h2>
        <label className="block text-sm font-medium">Name<input name="name" minLength={2} maxLength={80} required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <label className="block text-sm font-medium">Type
          <select name="type" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2">
            <option value="SAVINGS">Savings</option>
            <option value="CURRENT">Current</option>
            <option value="FIXED_DEPOSIT">Fixed deposit</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Annual interest (%)<input name="interestRatePercent" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <label className="block text-sm font-medium">Monthly fees (USD)<input name="fees" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <label className="block text-sm font-medium">Minimum balance (USD)<input name="minimumBalance" inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <button disabled={busy} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Creating…" : "Create product"}</button>
      </form>

      <section>
        <h2 className="text-lg font-semibold">Configured products</h2>
        <div className="mt-3 space-y-3">
          {products.map((product) => (
            <article key={product.id} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-semibold">{product.name}</h3>
                <span className="text-sm text-zinc-500">{product.type.toLowerCase().replaceAll("_", " ")}</span>
              </div>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="text-zinc-500">Annual interest</dt><dd>{(product.interestRate / 100).toFixed(2)}%</dd></div>
                <div><dt className="text-zinc-500">Fees</dt><dd>{formatMinorUnits(product.fees)}</dd></div>
                <div><dt className="text-zinc-500">Minimum balance</dt><dd>{formatMinorUnits(product.minimumBalance)}</dd></div>
              </dl>
            </article>
          ))}
          {!products.length && <p className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">No account products configured.</p>}
        </div>
      </section>
      {notice && <p role="status" className="lg:col-span-2 text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
