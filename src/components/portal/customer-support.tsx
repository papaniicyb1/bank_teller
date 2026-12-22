"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type SupportTicket = {
  id: string;
  subject: string;
  status: string;
  updatedAt: string;
  messages: { id: string; body: string; author: string; createdAt: string }[];
};

export function CustomerSupport({ tickets }: { tickets: SupportTicket[] }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/portal/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, message }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The support request could not be sent.");
        return;
      }
      setSubject("");
      setMessage("");
      setNotice("Support request created.");
      router.refresh();
    } catch {
      setNotice("The support request could not be sent. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function reply(ticketId: string) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/support/${ticketId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: replies[ticketId] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Your reply could not be sent.");
        return;
      }
      setReplies((current) => ({ ...current, [ticketId]: "" }));
      setNotice("Reply sent.");
      router.refresh();
    } catch {
      setNotice("Your reply could not be sent. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
      <form onSubmit={submit} className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Create a request</h2>
        <label className="block text-sm font-medium">
          Subject
          <input required minLength={5} maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Message
          <textarea required minLength={10} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-1 min-h-32 w-full rounded-md border border-slate-300 px-3 py-2" />
        </label>
        <button disabled={busy} className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Send request</button>
      </form>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Your requests</h2>
        {tickets.map((ticket) => (
          <article key={ticket.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-semibold">{ticket.subject}</h3>
              <span className="text-xs font-semibold text-slate-600">{ticket.status.replaceAll("_", " ")}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Updated {ticket.updatedAt}</p>
            <ol className="mt-4 space-y-3">
              {ticket.messages.map((item) => (
                <li key={item.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold text-slate-500">{item.author} · {item.createdAt}</p>
                  <p className="whitespace-pre-wrap">{item.body}</p>
                </li>
              ))}
            </ol>
            {ticket.status !== "CLOSED" && (
              <div className="mt-4">
                <label className="block text-sm font-medium">
                  Reply
                  <textarea minLength={10} maxLength={2000} value={replies[ticket.id] ?? ""} onChange={(event) => setReplies((current) => ({ ...current, [ticket.id]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-md border border-slate-300 px-3 py-2" />
                </label>
                <button type="button" disabled={busy} onClick={() => void reply(ticket.id)} className="mt-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Send reply</button>
              </div>
            )}
          </article>
        ))}
        {!tickets.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">You have no support requests yet.</p>}
      </section>
      {notice && <p role="status" className="lg:col-span-2 text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
