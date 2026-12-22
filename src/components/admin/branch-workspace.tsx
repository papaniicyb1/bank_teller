"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Branch = {
  id: string;
  name: string;
  code: string;
  location: string;
  _count: { staff: number; accounts: number };
};

export function BranchWorkspace({ branches }: { branches: Branch[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function createBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          code: String(form.get("code") ?? ""),
          location: String(form.get("location") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The branch could not be created.");
        return;
      }
      event.currentTarget.reset();
      setNotice("Branch created.");
      router.refresh();
    } catch {
      setNotice("The branch could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
      <form className="h-fit space-y-4 rounded-xl border border-zinc-200 bg-white p-5" onSubmit={createBranch}>
        <h2 className="text-lg font-semibold">Create branch</h2>
        <label className="block text-sm font-medium">Branch name<input name="name" minLength={2} maxLength={80} required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <label className="block text-sm font-medium">Branch code<input name="code" minLength={2} maxLength={16} pattern="[A-Za-z0-9-]+" required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 uppercase" /></label>
        <label className="block text-sm font-medium">Location<input name="location" minLength={2} maxLength={160} required className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2" /></label>
        <button disabled={busy} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Creating…" : "Create branch"}</button>
      </form>

      <section>
        <h2 className="text-lg font-semibold">Configured branches</h2>
        <div className="mt-3 space-y-3">
          {branches.map((branch) => (
            <article key={branch.id} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-semibold">{branch.name}</h3>
                <span className="font-mono text-sm text-zinc-500">{branch.code}</span>
              </div>
              <p className="mt-2 text-sm text-zinc-600">{branch.location}</p>
              <p className="mt-3 text-xs text-zinc-500">{branch._count.staff} staff · {branch._count.accounts} accounts</p>
            </article>
          ))}
          {!branches.length && <p className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">No branches configured.</p>}
        </div>
      </section>
      {notice && <p role="status" className="lg:col-span-2 text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
