type LoginHistoryEntry = {
  id: string;
  deviceLabel: string;
  createdAt: Date;
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function LoginHistoryList({ entries }: { entries: LoginHistoryEntry[] }) {
  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">Recent sign-ins</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Device labels are approximate and times are shown in UTC. This list records sign-ins; it does not show or revoke active sessions.
      </p>
      {entries.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">No sign-ins have been recorded yet.</p>
      ) : (
        <ol className="mt-4 divide-y divide-slate-100">
          {entries.map((entry) => (
            <li className="flex flex-wrap justify-between gap-2 py-3 text-sm" key={entry.id}>
              <span className="font-medium">{entry.deviceLabel}</span>
              <time className="text-slate-600" dateTime={entry.createdAt.toISOString()}>
                {dateFormatter.format(entry.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
