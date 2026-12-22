"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type QueueTicket = {
  id: string;
  subject: string;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  customerName: string;
  customerEmail: string;
  assignee: string | null;
  updatedAt: string;
  messages: { id: string; body: string; author: string; createdAt: string }[];
};

export function SupportQueue({ tickets }: { tickets: QueueTicket[] }) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, QueueTicket["status"]>>({});
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);

  async function update(ticket: QueueTicket, includeReply: boolean) {
    setNotice("");
    setWorkingId(ticket.id);
    try {
      const response = await fetch(`/api/admin/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statuses[ticket.id] ?? ticket.status,
          ...(includeReply ? { reply: replies[ticket.id] ?? "" } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The ticket could not be updated.");
        return;
      }
      setReplies((current) => ({ ...current, [ticket.id]: "" }));
      setNotice("Ticket updated.");
      router.refresh();
    } catch {
      setNotice("The ticket could not be updated. Check your connection.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500">{tickets.length} tickets (maximum 100 shown)</p>
      {tickets.map((ticket) => (
        <article key={ticket.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <h2 className="font-semibold">{ticket.subject}</h2>
              <p className="mt-1 text-sm text-zinc-600">{ticket.customerName} · {ticket.customerEmail}</p>
            </div>
            <p className="text-xs text-zinc-500">Updated {ticket.updatedAt}</p>
          </div>
          <p className="mt-2 text-xs text-zinc-500">Status: {ticket.status.replaceAll("_", " ")} · Assigned to: {ticket.assignee ?? "Unassigned"}</p>
          <ol className="mt-4 space-y-3">
            {ticket.messages.map((message) => (
              <li key={message.id} className="rounded-lg bg-zinc-50 p-3 text-sm">
                <p className="mb-1 text-xs font-semibold text-zinc-500">{message.author} · {message.createdAt}</p>
                <p className="whitespace-pre-wrap">{message.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr]">
            <label className="text-sm font-medium">
              Status
              <select value={statuses[ticket.id] ?? ticket.status} onChange={(event) => setStatuses((current) => ({ ...current, [ticket.id]: event.target.value as QueueTicket["status"] }))} className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2">
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="CLOSED">Closed</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Reply to customer
              <textarea minLength={10} maxLength={2000} value={replies[ticket.id] ?? ""} onChange={(event) => setReplies((current) => ({ ...current, [ticket.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-zinc-300 px-3 py-2" />
            </label>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={workingId === ticket.id} onClick={() => void update(ticket, false)} className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Update status</button>
            <button type="button" disabled={workingId === ticket.id} onClick={() => void update(ticket, true)} className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Send reply</button>
          </div>
        </article>
      ))}
      {!tickets.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No support tickets yet.</p>}
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
