"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type AuditItem = {
  id: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  ipAddress: string;
  createdAt: string;
};

export function AuditLogTable({ query, logs }: { query: string; logs: AuditItem[] }) {
  const router = useRouter();
  const [search, setSearch] = useState(query);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    const queryString = params.toString();
    router.push(`/admin/audit${queryString ? `?${queryString}` : ""}`);
  }

  return (
    <div>
      <form onSubmit={submitSearch} className="mb-4 flex max-w-xl gap-2">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          placeholder="Search action, target, email or fingerprint"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
        />
        <button className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Search</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Staff</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">IP address</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-b border-zinc-100 last:border-0">
                <td className="whitespace-nowrap px-4 py-3">{log.createdAt}</td>
                <td className="px-4 py-3">{log.actor}<span className="block text-xs text-zinc-500">{log.role.replaceAll("_", " ")}</span></td>
                <td className="px-4 py-3">{log.action}</td>
                <td className="px-4 py-3">{log.target}</td>
                <td className="px-4 py-3">{log.ipAddress}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">No audit records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-zinc-500">Showing at most 100 records.</p>
    </div>
  );
}
