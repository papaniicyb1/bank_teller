import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const branchSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(16).regex(/^[A-Za-z0-9-]+$/).transform((value) => value.toUpperCase()),
  location: z.string().trim().min(2).max(160),
});

async function isSuperAdmin(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true },
  });
  return user?.role === "SUPER_ADMIN" && user.status === "ACTIVE";
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await isSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });
  const branches = await prisma.branch.findMany({
    include: { _count: { select: { staff: true, accounts: true } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json(branches);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!(await isSuperAdmin(session.user.id))) return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = branchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the branch name, code and location." }, { status: 400 });

  try {
    const branch = await prisma.$transaction(async (transaction) => {
      const created = await transaction.branch.create({ data: parsed.data });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "BRANCH_CREATED",
          target: `Branch:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      return created;
    });
    return NextResponse.json(branch, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That branch code is already in use." }, { status: 409 });
    }
    console.error("Branch creation failed", error);
    return NextResponse.json({ error: "The branch could not be created." }, { status: 500 });
  }
}
