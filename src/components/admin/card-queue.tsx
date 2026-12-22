"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type CardRequest = {
  id: string;
  type: string;
  account: {
    number: string;
    branch: { name: string };
    customer: { fullName: string; user: { email: string } };
  };
};

export function CardQueue({ requests }: { requests: CardRequest[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  async function decide(id: string, decision: "ISSUE" | "REJECT") {
    setWorkingId(id);
    setNotice("");
    try {
      const response = await fetch(`/api/admin/cards/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The card request could not be reviewed.");
        return;
      }
      setNotice(decision === "ISSUE" ? "A demo card was issued." : "The request was rejected.");
      router.refresh();
    } catch {
      setNotice("The request failed. Check your connection.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {requests.map((card) => (
        <article key={card.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="font-semibold">{card.type.toLowerCase()} card request</h2>
          <p className="mt-2 text-sm text-zinc-600">{card.account.customer.fullName} · {card.account.customer.user.email}</p>
          <p className="mt-1 text-sm text-zinc-600">Account {card.account.number} · {card.account.branch.name}</p>
          <label className="mt-4 block text-sm font-medium">
            Review note
            <textarea minLength={5} maxLength={500} required value={notes[card.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [card.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-zinc-300 px-3 py-2" />
          </label>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={workingId === card.id} onClick={() => void decide(card.id, "ISSUE")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Issue demo card</button>
            <button type="button" disabled={workingId === card.id} onClick={() => void decide(card.id, "REJECT")} className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Reject</button>
          </div>
        </article>
      ))}
      {!requests.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No card requests are awaiting review.</p>}
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
