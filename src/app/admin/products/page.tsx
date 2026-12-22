import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ProductWorkspace } from "@/components/admin/product-workspace";
import { prisma } from "@/lib/prisma";

export default async function AdminProductsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "SUPER_ADMIN") redirect("/admin");

  const products = await prisma.accountProduct.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Account products</h1>
      <p className="mt-2 text-sm text-zinc-600">Configure fictional account products and illustrative rates for the demo.</p>
      <div className="mt-6">
        <ProductWorkspace products={products} />
      </div>
    </section>
  );
}
