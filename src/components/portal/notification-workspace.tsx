"use client";

import { useState } from "react";

type Preferences = { account: boolean; transaction: boolean; service: boolean; marketing: boolean };
type Notification = { id: string; category: string; message: string; readAt: string | null; createdAt: string };
const preferenceLabels: { key: keyof Preferences; label: string; description: string }[] = [
  { key: "account", label: "Account updates", description: "Account applications and account status changes." },
  { key: "transaction", label: "Transaction updates", description: "Simulated transfers and payment activity." },
  { key: "service", label: "Service updates", description: "Cards, support and other service requests." },
  { key: "marketing", label: "Product updates", description: "Optional product and feature announcements." },
];

export function NotificationWorkspace({
  initialPreferences,
  notifications,
}: {
  initialPreferences: Preferences;
  notifications: Notification[];
}) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function savePreferences() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/portal/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Preferences could not be saved.");
        return;
      }
      setNotice("Notification preferences saved.");
    } catch {
      setNotice("Preferences could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function markRead(id: string) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/portal/notifications/${id}`, { method: "PATCH" });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "Notification could not be updated.");
        return;
      }
      setReadIds((current) => [...current, id]);
    } catch {
      setNotice("Notification could not be updated. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Notification preferences</h2>
        <p className="mt-1 text-sm text-slate-600">These settings control which in-app demo notifications are created. No SMS or email is sent.</p>
        <div className="mt-4 space-y-4">
          {preferenceLabels.map(({ key, label, description }) => (
            <label key={key} className="flex items-start gap-3">
              <input type="checkbox" checked={preferences[key]} onChange={(event) => setPreferences((current) => ({ ...current, [key]: event.target.checked }))} className="mt-1" />
              <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-slate-500">{description}</span></span>
            </label>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={() => void savePreferences()} className="mt-5 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save preferences</button>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent notifications</h2>
        {notifications.map((notification) => {
          const isRead = Boolean(notification.readAt) || readIds.includes(notification.id);
          return (
            <article key={notification.id} className={`rounded-xl border bg-white p-4 ${isRead ? "border-slate-200" : "border-emerald-300"}`}>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{notification.category.toLowerCase()}</span>
                <time className="text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time>
              </div>
              <p className="mt-2 text-sm">{notification.message}</p>
              {!isRead && <button type="button" disabled={busy} onClick={() => void markRead(notification.id)} className="mt-3 text-sm font-semibold text-emerald-800 underline underline-offset-4 disabled:opacity-50">Mark as read</button>}
            </article>
          );
        })}
        {!notifications.length && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">No notifications yet.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
    </div>
  );
}
