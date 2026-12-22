"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Account = { id: string; number: string; product: { name: string } };
type Card = {
  id: string;
  type: string;
  status: string;
  last4: string;
  limitPese: number;
  reviewNote: string | null;
  account: { number: string; product: { name: string } };
};

export function CardWorkspace({ accounts, cards }: { accounts: Account[]; cards: Card[] }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [type, setType] = useState<"VIRTUAL" | "PHYSICAL">("VIRTUAL");
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function send(path: string, method: "POST" | "PATCH", body: object) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The card request could not be completed.");
        return;
      }
      setNotice("Card information updated.");
      router.refresh();
    } catch {
      setNotice("The request failed. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Request a demo card</h2>
        <p className="mt-1 text-sm text-slate-600">No full card number, PIN or security code is stored by this demo.</p>
        {accounts.length ? (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">
              Account
              <select value={accountId} onChange={(event) => setAccountId(event.target.value)} className="mt-1 block rounded-md border border-slate-300 px-3 py-2">
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.product.name} · {account.number}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Type
              <select value={type} onChange={(event) => setType(event.target.value as "VIRTUAL" | "PHYSICAL")} className="mt-1 block rounded-md border border-slate-300 px-3 py-2">
                <option value="VIRTUAL">Virtual</option>
                <option value="PHYSICAL">Physical (simulated)</option>
              </select>
            </label>
            <button type="button" disabled={busy} onClick={() => void send("/api/portal/cards", "POST", { accountId, type })} className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              Request card
            </button>
          </div>
        ) : <p className="mt-3 text-sm text-slate-600">An active account is required to request a card.</p>}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Your cards</h2>
        {cards.map((card) => (
          <article key={card.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{card.type === "VIRTUAL" ? "Virtual" : "Physical"} demo card</h3>
                <p className="mt-1 text-sm text-slate-600">{card.account.product.name} · {card.account.number}</p>
                {card.last4 && <p className="mt-2 font-mono text-sm">•••• {card.last4}</p>}
                {card.reviewNote && <p className="mt-2 text-sm text-slate-600">Staff note: {card.reviewNote}</p>}
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{card.status.toLowerCase()}</span>
            </div>
            {card.status === "ACTIVE" && (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="text-sm font-medium">
                  Daily limit (USD)
                  <input type="number" min="0" max="50000" step="0.01" value={limits[card.id] ?? (card.limitPese / 100).toFixed(2)} onChange={(event) => setLimits((current) => ({ ...current, [card.id]: event.target.value }))} className="mt-1 block w-36 rounded-md border border-slate-300 px-3 py-2" />
                </label>
                <button type="button" disabled={busy} onClick={() => void send(`/api/portal/cards/${card.id}`, "PATCH", { action: "SET_LIMIT", limitPese: Math.round(Number(limits[card.id] ?? card.limitPese / 100) * 100) })} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Save limit</button>
                <button type="button" disabled={busy} onClick={() => void send(`/api/portal/cards/${card.id}`, "PATCH", { action: "FREEZE" })} className="rounded-md border border-amber-400 px-3 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50">Freeze card</button>
              </div>
            )}
            {card.status === "FROZEN" && (
              <button type="button" disabled={busy} onClick={() => void send(`/api/portal/cards/${card.id}`, "PATCH", { action: "UNFREEZE" })} className="mt-4 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Unfreeze card</button>
            )}
          </article>
        ))}
        {!cards.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">You do not have any cards or pending card requests.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
