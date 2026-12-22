import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { csvCell, getDefaultStatementRange, parseStatementRange } from "@/lib/statement";
import { prisma } from "@/lib/prisma";
import { getAccountStatement } from "@/server/services/statements";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const url = new URL(request.url);
  const accountId = url.searchParams.get("accountId");
  if (!accountId || accountId.length > 191) {
    return NextResponse.json({ error: "Choose an account for the statement." }, { status: 400 });
  }
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const range = from === null && to === null
    ? getDefaultStatementRange()
    : parseStatementRange(from, to);
  if (!range) return NextResponse.json({ error: "Choose a valid period of no more than 366 days." }, { status: 400 });

  try {
    const statement = await getAccountStatement(user.customer.id, accountId, range);
    if (statement.kind === "NOT_FOUND") return NextResponse.json({ error: "The selected account was not found." }, { status: 404 });
    if (statement.tooManyRows) {
      return NextResponse.json({ error: "This period contains too many entries. Select a shorter period." }, { status: 413 });
    }

    const headers = [
      "Posted at (UTC)",
      "Account number",
      "Reference",
      "Type",
      "Debit (USD)",
      "Credit (USD)",
      "Balance (USD)",
    ];
    const rows = statement.rows.map((row) => [
      row.postedAt?.toISOString() ?? "",
      statement.accountNumber,
      row.reference,
      row.type,
      (row.debit / 100).toFixed(2),
      (row.credit / 100).toFixed(2),
      (row.balance / 100).toFixed(2),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const filename = `demo-statement-${statement.accountNumber}-${from ?? "recent"}-${to ?? "recent"}.csv`;
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Statement export failed", error);
    return NextResponse.json({ error: "The statement could not be generated." }, { status: 500 });
  }
}