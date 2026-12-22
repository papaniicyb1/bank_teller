import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { demoLoanConfig } from "@/config/products";
import { CurrencyConverter, LoanCalculator } from "@/components/public/calculators";
import { SiteShell } from "@/components/public/site-shell";
import { siteConfig } from "@/config/site";

type ContentPage = {
  title: string;
  eyebrow: string;
  intro: string;
  sections: { title: string; body: string }[];
};

const content: Record<string, ContentPage> = {
  about: {
    eyebrow: "About us",
    title: "A clearer way to explore digital banking",
    intro: `${siteConfig.brand} is a fictional student project demonstrating an accessible, US-style financial app.`,
    sections: [
      { title: "Our purpose", body: "Make everyday banking journeys easier to understand, from choosing an account to reviewing a transaction." },
      { title: "Our principles", body: "Clarity, privacy, inclusion and responsible handling of customer information shape this demo." },
      { title: "A demonstration", body: "This application is not a financial institution. All products, rates, people and balances shown are fictional and illustrative." },
    ],
  },
  personal: {
    eyebrow: "Personal banking",
    title: "Choose an account for the way you live",
    intro: "Compare fictional account options for a product-design demonstration. Terms and rates are examples, not financial offers.",
    sections: [
      { title: "Everyday Savings", body: "A simple account concept for saving regularly and reviewing your balance in one place." },
      { title: "Current Account", body: "An illustrative account concept for everyday incoming and outgoing payments." },
      { title: "Fixed Deposit", body: "A sample fixed-term savings concept. Any example interest rate is for demonstration only." },
      { title: "What you would need", body: "A real provider may ask for identity documents, contact details and other information. Do not upload real identity documents to this demo." },
    ],
  },
  business: {
    eyebrow: "Business banking",
    title: "Tools for a growing business",
    intro: "Explore a concept for business accounts, collections and payroll. No real business account can be opened here.",
    sections: [
      { title: "Business accounts", body: "A sample account overview designed to separate business activity from personal spending." },
      { title: "Collections and payments", body: "Illustrative workflows for tracking incoming payments, suppliers and payroll." },
      { title: "Business finance", body: "Loan scenarios in this demo do not represent credit decisions, rates or eligibility." },
    ],
  },
  loans: {
    eyebrow: "Loans",
    title: "Explore a simulated loan application",
    intro: "Use the calculator and, after signing in with a verified demo profile, submit a simulated loan request for staff review. Nothing is disbursed.",
    sections: [
      { title: "Review stages", body: "A demo loan officer recommends or rejects applications; a separate branch manager makes the final decision." },
      { title: "Illustrative schedule only", body: `Approval creates a flat-rate estimate at ${(demoLoanConfig.annualFlatRateBasisPoints / 100).toFixed(2)}% annually. This demo does not disburse funds, collect repayments or provide a credit decision.` },
      { title: "Documents", body: "A real lender may request proof of identity, income and other records. Never submit sensitive documents to this demo." },
    ],
  },
  cards: {
    eyebrow: "Cards",
    title: "A card experience designed around control",
    intro: "Request a masked demo card, manage its simulated status and set a demo limit after signing in. No usable payment card is issued.",
    sections: [
      { title: "Card controls", body: "Customers can freeze or unfreeze a demo card and set its displayed daily limit. No card-payment authorization is connected to that limit." },
      { title: "Request a card", body: "Customer-service staff review requests and issue a masked demo record. The system never stores a full card number, PIN or security code." },
    ],
  },
  digital: {
    eyebrow: "Digital banking",
    title: "Your banking journeys, in one place",
    intro: "Explore a concept for viewing accounts, sending simulated transfers and keeping track of account activity.",
    sections: [
      { title: "Stay informed", body: "A customer portal can bring balances, recent activity and notifications together." },
      { title: "Protect your account", body: "Use unique passwords, enable multi-factor authentication where available and never share one-time codes." },
      { title: "Register safely", body: "This demo uses fictional accounts. Do not enter real credentials or identity information." },
    ],
  },
  rates: {
    eyebrow: "Rates and fees",
    title: "Understand example rates before you explore",
    intro: "This student demo supports US dollars (USD) only. It does not provide live exchange rates or quotes.",
    sections: [
      { title: "Illustrative account fees", body: "No fee schedule is in force. Any fees shown in this software prototype are placeholders." },
      { title: "Rates change", body: "Real interest and exchange rates are set by financial providers and can change. Confirm details directly with a licensed provider." },
    ],
  },
  branches: {
    eyebrow: "Branches",
    title: "Find a service point",
    intro: "These fictional city-based examples are for interface testing only. There are no operating branches or in-person services.",
    sections: [
      { title: "Austin, Texas · Demo location", body: "Fictional service-point preview. No address, opening hours, or in-person service is available." },
      { title: "Columbus, Ohio · Demo location", body: "Fictional service-point preview. No address, opening hours, or in-person service is available." },
      { title: "Raleigh, North Carolina · Demo location", body: "Fictional service-point preview. No address, opening hours, or in-person service is available." },
    ],
  },
  news: {
    eyebrow: "News",
    title: "Updates from the demo",
    intro: "Fictional articles show how news and education content could appear on the public website.",
    sections: [
      { title: "Building safer digital habits", body: "A short guide to recognizing suspicious links and protecting account information." },
      { title: "A look at accessible banking design", body: "How clear language and thoughtful mobile layouts can make common tasks easier." },
      { title: "Understanding simulated balances", body: "Why the prototype separates example balances from real financial services." },
    ],
  },
  help: {
    eyebrow: "Help centre",
    title: "How can we help?",
    intro: "Common questions about this simulated banking prototype.",
    sections: [
      { title: "Is this a real bank?", body: "No. This project is a software demonstration and does not provide banking services." },
      { title: "Is my money real?", body: "No. The application is intended to use simulated balances only." },
      { title: "Can I report a real fraud case here?", body: "No. Contact your bank and relevant authorities using their official channels. Do not share sensitive information here." },
      { title: "Can I upload ID documents?", body: "No. Do not upload real identity documents or personal financial data to this demo." },
    ],
  },
  contact: {
    eyebrow: "Contact",
    title: "Get in touch about the prototype",
    intro: "This is a fictional demonstration. Contact details and support channels are not staffed.",
    sections: [
      { title: "Project enquiries", body: "Use the repository or project owner’s verified contact details for software questions." },
      { title: "Urgent account matters", body: "This demo cannot assist with real accounts, payments, fraud or emergencies. Contact your actual financial provider." },
    ],
  },
  "open-account": {
    eyebrow: "Open an account",
    title: "Apply for a simulated account",
    intro: "Registered demo customers with verified fictional profiles can submit an account application for staff review.",
    sections: [
      { title: "1. Register with fictional details", body: "Create a demo login and enroll an authenticator. Never use your real password, contact details or identity information." },
      { title: "2. Complete demo identity review", body: "A demo compliance user must review your fictional profile before you can apply. No identity documents are collected." },
      { title: "3. Submit an account request", body: "Choose an illustrative product and branch in the customer portal. Approval creates an empty simulated account only." },
    ],
  },
  "application-status": {
    eyebrow: "Application status",
    title: "Track your demo application",
    intro: "Sign in to see application status, staff questions and any account opened in this simulated system.",
    sections: [
      { title: "Keep your reference", body: "Your application reference is shown in the authenticated customer portal. This demo does not send SMS or email updates." },
    ],
  },
  "reset-password": {
    eyebrow: "Password reset",
    title: "Reset a demo password with your authenticator",
    intro: "A reset email or SMS is not sent. Verify the authenticator already enrolled on the account to choose a new password.",
    sections: [
      { title: "Authenticator required", body: "If you have lost access to your authenticator, this demo cannot safely verify your identity or restore it. Do not enter real credentials or personal information." },
    ],
  },
  privacy: {
    eyebrow: "Privacy",
    title: "Privacy notice for this prototype",
    intro: "This demonstration is not designed to collect real customer information. Do not enter sensitive personal, identity or financial data.",
    sections: [
      { title: "Demo data", body: "Any seeded names, contact information and balances are fictional examples." },
      { title: "Production readiness", body: "This prototype does not constitute a complete privacy program, data-retention policy or regulatory disclosure." },
    ],
  },
  terms: {
    eyebrow: "Terms",
    title: "Terms of demonstration use",
    intro: "This website is provided solely as a software demonstration. It is not an offer or provision of financial services.",
    sections: [
      { title: "No financial service", body: "No deposit, payment, loan, card or account service is provided by this prototype." },
      { title: "No reliance", body: "Example rates, calculations, product details and content are not financial advice or contractual terms." },
    ],
  },
  security: {
    eyebrow: "Security",
    title: "Stay safer online",
    intro: "Security guidance for exploring this simulated application.",
    sections: [
      { title: "Protect your credentials", body: "Never share passwords or one-time codes. Use a unique password for every real account." },
      { title: "Check links and requests", body: "Be cautious of unexpected messages asking you to sign in, transfer money or disclose personal information." },
      { title: "Report real concerns", body: "Contact the financial provider involved using a verified phone number or website." },
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(content).map((page) => ({ page }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ page: string }>;
}): Promise<Metadata> {
  const { page } = await params;
  return { title: content[page]?.title ?? "Page not found" };
}

export default async function PublicPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page } = await params;
  const item = content[page];
  if (!item) notFound();
  const articleSlugs = [
    "safer-digital-habits",
    "accessible-banking-design",
    "simulated-balances",
  ];

  return (
    <SiteShell>
      <main>
        <section className="bg-emerald-950 text-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-300">{item.eyebrow}</p>
            <h1 className="mt-4 max-w-4xl text-4xl font-bold leading-tight sm:text-5xl">{item.title}</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-emerald-50/80 sm:text-lg">{item.intro}</p>
          </div>
        </section>
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:py-14">
          <div className="space-y-5">
            {item.sections.map((section, index) => (
              <article key={section.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-bold">{section.title}</h2>
                <p className="mt-2 leading-7 text-slate-600">{section.body}</p>
                {page === "news" && (
                  <Link
                    className="mt-4 inline-block text-sm font-semibold text-emerald-800 underline underline-offset-4"
                    href={`/news/${articleSlugs[index]}`}
                  >
                    Read article
                  </Link>
                )}
              </article>
            ))}
          </div>
          <aside className="h-fit rounded-2xl bg-emerald-50 p-6">
            <p className="text-sm font-bold uppercase tracking-wide text-emerald-900">Demo notice</p>
            <p className="mt-2 text-sm leading-6 text-emerald-950/80">
              This prototype is not a bank. No real accounts, payments, loans or financial advice are available.
            </p>
            <Link href="/help" className="mt-4 inline-block text-sm font-semibold text-emerald-900 underline underline-offset-4">Visit the help centre</Link>
          </aside>
        </div>
        {page === "loans" && <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6"><LoanCalculator /></div>}
        {page === "rates" && <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6"><CurrencyConverter /></div>}
        {(page === "loans" || page === "cards") && (
          <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
            <Link className="inline-flex rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" href="/login">Sign in to the demo portal</Link>
            <Link className="ml-3 inline-flex rounded-lg border border-emerald-800 px-5 py-3 font-semibold text-emerald-900" href="/register">Create a demo profile</Link>
          </div>
        )}
        {page === "open-account" && (
          <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
            <Link className="inline-flex rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" href="/register">Create a demo customer profile</Link>
            <Link className="ml-3 inline-flex rounded-lg border border-emerald-800 px-5 py-3 font-semibold text-emerald-900" href="/login">Sign in</Link>
          </div>
        )}
        {page === "application-status" && (
          <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
            <Link className="inline-flex rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" href="/login">Sign in to view applications</Link>
          </div>
        )}
      </main>
    </SiteShell>
  );
}
