import Link from "next/link";
import { auth } from "@/auth";
import { StatementPrintButton } from "@/components/portal/statement-print-button";
import { formatMinorUnits } from "@/lib/money";
import { formatStatementDate, getDefaultStatementRange, parseStatementRange } from "@/lib/statement";
import { prisma } from "@/lib/prisma";
import { getAccountStatement } from "@/server/services/statements";

type SearchParams = Promise<{ accountId?: string; from?: string; to?: string }>;

export default async function StatementsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({
        where: { userId: session.user.id },
        select: { id: true },
      })
    : null;
  const accounts = customer
    ? await prisma.account.findMany({
        where: { customerId: customer.id },
        select: { id: true, number: true },
        orderBy: { number: "asc" },
      })
    : [];
  const params = await searchParams;
  const accountId = accounts.some((account) => account.id === params.accountId)
    ? params.accountId!
    : accounts[0]?.id;
  const range = params.from === undefined && params.to === undefined
    ? getDefaultStatementRange()
    : parseStatementRange(params.from ?? null, params.to ?? null);
  const statement = customer && accountId && range
    ? await getAccountStatement(customer.id, accountId, range)
    : null;
  const dateFrom = range ? formatStatementDate(range.from) : params.from ?? "";
  const dateTo = range
    ? formatStatementDate(new Date(range.toExclusive.getTime() - 24 * 60 * 60 * 1000))
    : params.to ?? "";
  const exportHref = accountId && range
    ? `/api/portal/statements?${new URLSearchParams({
        accountId,
        from: dateFrom,
        to: dateTo,
      }).toString()}`
    : null;
  const utcDateTime = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Statements</h1>
      <p className="mt-2 text-sm text-slate-600">Download or print a simulated account activity statement. Amounts are demo ledger entries only.</p>

      <form method="get" className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
        <label className="text-sm font-medium">Account
          <select name="accountId" defaultValue={accountId} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" required>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.number}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">From (UTC)
          <input type="date" name="from" defaultValue={dateFrom} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium">To (UTC)
          <input type="date" name="to" defaultValue={dateTo} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <button type="submit" className="self-end rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white">View statement</button>
      </form>

      {!accounts.length ? (
        <p className="mt-6 rounded-xl bg-white p-5 text-sm text-slate-600">No accounts are available for a statement.</p>
      ) : !range ? (
        <p role="alert" className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-950">Choose valid dates no more than 366 days apart.</p>
      ) : statement?.kind === "NOT_FOUND" ? (
        <p role="alert" className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-950">The selected account could not be found.</p>
      ) : statement?.tooManyRows ? (
        <p role="alert" className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-950">This period has too many entries. Select a shorter period.</p>
      ) : statement?.kind === "OK" ? (
        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Account {statement.accountNumber}</h2>
              <p className="text-sm text-slate-600">{dateFrom} to {dateTo} (UTC)</p>
            </div>
            <div className="flex gap-2 print:hidden">
              {exportHref && <Link href={exportHref} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold">Download CSV</Link>}
              <StatementPrintButton />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap justify-between gap-3 border-y border-slate-200 py-3 text-sm">
            <p>Opening balance: <strong>{formatMinorUnits(statement.openingBalance)}</strong></p>
            <p>Closing balance: <strong>{formatMinorUnits(statement.closingBalance ?? statement.openingBalance)}</strong></p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr><th className="px-3 py-2">Date (UTC)</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Reference</th><th className="px-3 py-2 text-right">Debit</th><th className="px-3 py-2 text-right">Credit</th><th className="px-3 py-2 text-right">Balance</th></tr>
              </thead>
              <tbody>
                {statement.rows.map((row) => (
                  <tr key={row.reference} className="border-b border-slate-100 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2">{row.postedAt ? `${utcDateTime.format(row.postedAt)} UTC` : "—"}</td>
                    <td className="px-3 py-2">{row.type.toLowerCase().replaceAll("_", " ")}</td>
                    <td className="px-3 py-2 font-mono text-xs">{row.reference}</td>
                    <td className="px-3 py-2 text-right">{row.debit ? formatMinorUnits(row.debit) : "—"}</td>
                    <td className="px-3 py-2 text-right">{row.credit ? formatMinorUnits(row.credit) : "—"}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatMinorUnits(row.balance)}</td>
                  </tr>
                ))}
                {!statement.rows.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">No posted activity during this period.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-slate-500 print:hidden">Use Print / Save as PDF to create a local PDF copy.</p>
        </section>
      ) : (
        <p role="alert" className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-950">The statement could not be loaded.</p>
      )}
    </section>
  );
}