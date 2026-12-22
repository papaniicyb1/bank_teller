import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteShell } from "@/components/public/site-shell";

const articles: Record<string, { title: string; summary: string; paragraphs: string[] }> = {
  "safer-digital-habits": {
    title: "Building safer digital habits",
    summary: "Simple reminders for protecting accounts online.",
    paragraphs: [
      "Use a unique password for each service, and turn on multi-factor authentication when it is offered.",
      "Treat unexpected links and requests for one-time codes with caution. Contact your financial provider through a channel you have independently verified.",
      "This article is educational demo content and does not replace guidance from your financial institution.",
    ],
  },
  "accessible-banking-design": {
    title: "A look at accessible banking design",
    summary: "Clear language and mobile-first layouts make routine tasks easier.",
    paragraphs: [
      "Interfaces should use readable text, visible focus states and descriptive labels for interactive controls.",
      "Important actions should explain what will happen before a customer confirms them.",
    ],
  },
  "simulated-balances": {
    title: "Understanding simulated balances",
    summary: "Why this prototype uses examples rather than real money.",
    paragraphs: [
      "The application is a software demonstration. Seeded data and balances are fictional and cannot be used to make or receive payments.",
      "A production financial service requires appropriate licensing, controls and independent review.",
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(articles).map((slug) => ({ slug }));
}

export default async function NewsArticle({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = articles[slug];
  if (!article) notFound();

  return (
    <SiteShell>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <Link href="/news" className="text-sm font-semibold text-emerald-800 underline underline-offset-4">Back to news</Link>
        <article className="mt-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">News · Demo content</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight">{article.title}</h1>
          <p className="mt-4 text-lg text-slate-600">{article.summary}</p>
          <div className="mt-8 space-y-5 leading-7 text-slate-700">
            {article.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </article>
      </main>
    </SiteShell>
  );
}
