export type StatementRange = {
  from: Date;
  toExclusive: Date;
};

export function getDefaultStatementRange(now = new Date()): StatementRange {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from, toExclusive: new Date(to.getTime() + 24 * 60 * 60 * 1000) };
}

export function formatStatementDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseCalendarDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value ? date : null;
}

export function parseStatementRange(fromValue: string | null, toValue: string | null): StatementRange | null {
  if (!fromValue || !toValue) return null;
  const from = parseCalendarDate(fromValue);
  const to = parseCalendarDate(toValue);
  if (!from || !to || from > to) return null;
  const toExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000);
  if (toExclusive.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) return null;
  return { from, toExclusive };
}

export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
