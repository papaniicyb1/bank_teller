"use client";

export function StatementPrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white"
    >
      Print / Save as PDF
    </button>
  );
}
