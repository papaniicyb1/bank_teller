# PM Finance: US-Style Student Simulation Build Plan

This file replaces `docs/BUILD_PLAN.md`. Save it as `docs/BUILD_PLAN.md` (overwrite) and tell your VS Code agent:
"Read AGENTS.md, then docs/BUILD_PLAN.md, then execute the workstreams in priority order."

## Current project scope

PM Finance is a fictional student project with a US-style interface and USD-only simulated balances. It is not a US bank or other financial institution, has no real customers or deposits, and provides no real financial services. All locations, accounts, rates, and workflows are examples. Real payment, card, and foreign-exchange providers remain disabled.

## 0. Rules for the agent

1. Read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before writing Next.js code.
2. One Git branch per workstream. Commit after each working feature. Open a pull request per workstream.
3. After each feature run `pnpm run lint`, `pnpm test`, `pnpm run build`. Never leave the build broken.
4. Money is integer minor units (cents for the current USD-only demo) plus a currency code. Never floats. Never `Number(x) * 100`.
5. Every state-changing API route: check session, check role on the server, validate with Zod, check `Origin`, write an audit log entry, return `{ error }` with the right status.
6. Never commit `.env`, secrets or real customer data. Seed data is fictional.
7. Write the test first for money, permissions and approvals.
8. Ask before destructive migrations or deleting files.
9. No new dependency without a one-line justification in the pull request.

### Honesty rules (non-negotiable)

The bank is not licensed yet. The site must never imply otherwise.

- All status wording comes from `src/config/site.ts`. Pages must not hard-code it.
- While `LIVE_MODE=false`: show the status banner "Pre-launch: not yet licensed, no deposits held" on every page, hold no real money, and keep real payment providers off.
- Never show phrases such as "FDIC", "insured", "deposit protection", "licensed by", "regulated by" or a licence number unless `site.ts` contains a verified licence record. Add a test that fails the build if these phrases appear while `LIVE_MODE=false`.
- Never present the bank as a US, UK or EU institution, and never use a regulator's name or logo without a written agreement.
- Do not use the word "Bank" in the brand name until a licence or licensed partner allows it. Make the brand name a single config value so it can be changed in one place.
- Turning `LIVE_MODE` on requires a signed partner or licence record in `site.ts` and a passing `pnpm run compliance:check`.

## 1. Archived audit of the original Ghana demo site

The findings below describe the prior Ghana-branded demo and are historical. Recheck applicable items against the current PM Finance student simulation before treating them as current.

Pages checked: home, personal, business, loans, cards, rates, open-account, branches, help. Not yet checked: digital, about, contact, news, security, privacy, terms, login, register, portal, admin. The agent must review those in the code and fix the same classes of problem.

Findings, in priority order:

Priority | Finding | Fix

P0 | The home page still links to `/admin` ("Staff demo") | Remove from every public page. Staff sign-in lives at `/admin/login` and is protected by `middleware.ts`

P0 | Original loan page and calculator used inconsistent methods and rates | The demo now uses one configured flat rate and shows payment, interest, total repayment, and fees; APR remains explicitly uncalculated and must be implemented before any real lending use.

P0 | Original currency converter showed an inverted illustrative rate | The current student demo is USD-only and has no converter or FX quote. Implement a rates adapter only as a later, explicitly simulated/authorized feature.

P1 | No contact details anywhere (Help, Cards, Business). Only a footer link | Contact page and footer: email, phone, address, hours, complaints process

P1 | Branches page has three placeholder branches without addresses, phone, map or search | Branch cards with address, phone, hours, services, map link and search

P1 | Rates page says "No fee schedule is in force" | Real fee and rate tables from the database (admin-editable) with an "effective from" date

P1 | Cards page says the daily limit is display-only | Enforce the limit in card authorisation logic, or remove the control until it works

P1 | Open-account says no identity documents are collected | Add a secure KYC upload and review workflow (workstream E)

P1 | Business and Digital pages have no calculators, comparisons or real product detail | Add comparison tables and calculators

P2 | No FAQ accordion, search, language option or accessibility statement | Add (workstream B)

P2 | Footer: "Demo environment only" and every page says "Demonstration only" | Replace with the honest pre-launch banner driven by `site.ts`

## 2. Design system and CSS

Use the UI kit (`src/components/ui`). Extend `globals.css` with these tokens and keep them as the single source of truth:

```
:root {
  --background: #f6f8fb;  --foreground: #0f172a;  --muted: #64748b;
  --border: #e2e8f0;      --brand: #065f46;        --brand-strong: #022c22;
  --brand-soft: #ecfdf5;  --accent: #10b981;
  --danger: #b91c1c;      --warning: #b45309;      --info: #0369a1;
  --radius-card: 1rem;    --radius-control: 0.75rem;
  --shadow-card: 0 1px 2px rgb(15 23 42 / 0.06);
}
```

Rules:

- Cards: `rounded-2xl border border-border bg-white shadow-sm`. Hover on clickable cards: `-translate-y-0.5` and a stronger border.
- Type scale: page title `text-3xl font-bold tracking-tight`, section title `text-xl font-semibold`, body `text-sm leading-6`, caption `text-xs text-muted`. Money and account numbers use `.tabular`.
- Spacing: pages use `max-w-7xl px-4 sm:px-6`, sections `py-14 sm:py-20`, card padding `p-5 sm:p-6`.
- Forms: every field has a visible label, hint and error text. Controls `rounded-xl border-border px-3 py-2.5`, focus ring from `:focus-visible`. Buttons minimum height 44 px.
- States: every list has a skeleton, an empty state and an error state.
- Mobile first: all pages must work at 360 px. Tables become stacked cards under 640 px.
- Accessibility: WCAG 2.2 AA contrast, keyboard use, `aria-live` for notices, reduced-motion support, skip-to-content link.
- Dark mode: add `prefers-color-scheme` tokens as a later task (P2).

## 3. Page-by-page specification

### Public pages

Page | Sections and card layout

Home `/` | Status banner · hero with sample account preview card · 4 product cards · "how it works" 3 step cards · security cards · rates snapshot card · news cards · final call to action

Personal `/personal` | Account cards (Everyday, Savings, Fixed deposit) with rate, fee, minimum balance · comparison table card · requirements card · interest calculator card · FAQ accordion

Business `/business` | Account cards · collections and payroll feature cards · business loan card with calculator · enquiry form card

Loans `/loans` | Loan type cards · calculator card (amount slider, term select, method toggle, result with total cost and APR) · eligibility card · documents checklist card · rate disclosure card

Cards `/cards` | Card visuals (virtual, physical) · controls card (freeze, limits, travel) · fees card · "how to request" steps · security card

Digital banking `/digital` | Feature grid cards with screenshots of the portal · mobile-first section · security explainer · registration steps

Rates and fees `/rates` | Tabs: savings rates, loan rates, fees, exchange rates · effective date chip · currency converter card with source and timestamp

Branches `/branches` | Search and filter bar card · branch cards (address, phone, hours, services) · map panel · ATM list

Help `/help` | Search box · popular topics cards · FAQ accordion · contact options card · complaints process card · fraud reporting card

About `/about` | Story · mission · leadership cards · regulatory status card (honest, from `site.ts`) · milestones

Contact `/contact` | Contact form card · phone, email, address cards · hours · complaints link

News `/news`, `/news/[slug]` | Article cards with category chips · article page with related articles

Security `/security` | Safeguard cards · tips to avoid scams · how to report fraud · responsible disclosure contact

Privacy, Terms, Complaints | Readable legal layout with table of contents, last-updated date, print style

Open account `/open-account` | Stepper card (details, identity, review, submit) · progress saved · reference number · tracking link

Login, Register, Reset | Centred card · clear errors · authenticator step · recovery codes · no admin links

### Customer portal (`PortalShell`: sidebar on desktop, bottom bar on phones)

Page | Layout

Dashboard | 3 `StatCard` · `AccountCard` grid · quick actions card · recent transactions card · spending chart card · alerts card

Accounts and detail | `AccountCard` header · filter bar · `DataTable` · statement download

Transfer | Form card plus recent recipients card · name check · review summary · authenticator step · receipt card

Beneficiaries, Scheduled, Bills | List cards with status badges · add and edit drawers

Statements | Account and period picker card · PDF and CSV downloads

Cards | Card tiles with status, last4, limit slider, freeze toggle

Loans | Calculator card · application card · loan cards with repayment progress bar and schedule

Savings goals | Goal cards with progress rings

Support | Request card plus ticket list · chat-style thread

Notifications | Unread tabs · notification cards · preferences card

Profile and security | Details · identity status · password · authenticator and recovery codes · devices and login history

### Admin (`AdminShell`: role-based sidebar, global search, pending-approvals badge)

Page | Layout

Dashboard | `StatCard` row · volume chart · work queue

Customers, accounts, applications, KYC, cards, loans, tickets, alerts | Filter bar · `DataTable` · slide-over detail panel · action buttons with confirm dialogs

Approvals | Single queue with before and after values · approve or reject with reason

Teller desk | Account lookup · deposit and withdrawal · receipt · end-of-day balance

Reports | Date range · cards with totals · CSV export

Products, fees, branches, content, settings | Editable tables with effective dates and audit history

Staff and roles | Staff list · invite · permission matrix

Audit log | Read-only searchable table

## 4. Workstreams (priority order)

### A. Security and secrets (P0)

- [ ] Replace `AUTH_SECRET` and `OTP_ENCRYPTION_KEY` in local and Vercel environments. Re-enrol test accounts.
- [x] Keep `.env.example` tracked while ignoring real env files; validate server variables with Zod at startup.
- [x] Login throttling by email and by IP. Audit failed and locked attempts.
- [x] Protect `/portal/**` and `/admin/**` through server-side session and role checks in layouts and APIs; Next.js 16 `src/proxy.ts` is not relied on as the authorization boundary. Staff login is at `/admin/login`.
- [x] Origin check and rate limits on API routes. CSP header. Canonical origin and trusted hosts from `AUTH_URL`.
- [x] Password reset with a ten-minute single-use token delivered through optional Resend email, an authenticator challenge, and hashed one-time recovery codes; bounded recent sign-in history with coarse device labels and pseudonymized IPs. The authenticator-only reset flow remains available when email delivery is off. SMS delivery and active-session/device revocation are not implemented.
- [x] Warn signed-in customers and staff before the 30-minute idle session expires.
- [x] Scheduled payment route returns 503 when no processor secret is configured, requires an authenticated scheduler request, and processes payments idempotently.

### B. Honesty config and UI system (P0)

- [x] Centralize brand, status banner, `LIVE_MODE`, empty contact/licence records, and USD-only support in `src/config/site.ts`.
- [x] Add the honesty-rule compliance test and `npm run compliance:check`; it runs during builds.
- [ ] Replace all hard-coded "demo" wording and finish all remaining public contact/licence content.
- [ ] Apply the design system and page specifications in sections 2 and 3 to every page. Add `PortalShell`, `AdminShell`, `Field` components, `DataTable`, `Toast`, `Skeleton`, `error.tsx`, `loading.tsx`.
- [ ] Fix every P0 and P1 finding in section 1.

### C. Shared client code (P1)

- [ ] `apiFetch` and `useAction` replacing the repeated fetch, busy, notice and `router.refresh()` code in the account application, card, support, loan, notification and transfer components.
- [ ] One Zod schema per route shared by browser and server. One `formatDate` and money formatter.
- [ ] Card limit and loan amount: parse with `parseGhsToPesewas` on the server. Remove float maths.

### D. Money correctness (P0)

- [ ] Test 50 parallel transfers. `pnpm run ledger:check` (debits equal credits, balances equal ledger sums), nightly in CI.
- [ ] Reversals with maker-checker. Limits and fees. Name check before transfers. Statements (PDF, CSV). Interest accrual. End-of-day reconciliation.
- [ ] Multi-currency ledger (section 5).

### E. Missing features (P1)

- [ ] Beneficiaries, scheduled and recurring payments, bills and airtime, savings goals, receipts.
- [ ] Loan disbursement and repayment, arrears, reducing-balance method, APR disclosure.
- [ ] KYC document upload with encrypted storage, access logging and a reviewer workflow.
- [x] Password reset email delivery through Resend, off until both provider variables are configured. General notification and SMS delivery remain disabled.

### F. Admin and operations (P1)

- [ ] Dashboard, teller desk, approvals centre, reports, editors for products, fees, rates, branches and content. Fraud rules creating cases.

### G. Reliability and delivery (P1)

- [ ] `docker-compose.yml` for local PostgreSQL. GitHub Actions: install, lint, test, build, migration check, ledger check.
- [ ] Playwright flows: register, enrol authenticator, sign in, apply, staff approval, transfer, card freeze, support ticket.
- [ ] Sentry, structured logs without personal data, `/api/health`.
- [ ] Neon with `DATABASE_URL` (pooled) and `DIRECT_URL` (migrations), Prisma `directUrl`. Point-in-time restore plus a daily encrypted dump to separate storage. A written, tested restore procedure.
- [ ] Vercel Cron for scheduled jobs, protected by `CRON_SECRET`.

### H. Compliance readiness (P0 before any real money)

- [ ] Pages: privacy, terms, complaints, fees. Have a qualified lawyer review any future jurisdiction-specific disclosures and data-retention rules.
- [ ] `docs/LICENSING.md`: licence or partner checklist (section 6). Risk register in `docs/RISKS.md`.

## 5. International and US-style readiness

Goal: prepare a fictional multi-country demo. A US-style interface does not make this project a US institution or authorize real financial services.

- [ ] Currency on every account, transaction and ledger line (`USD` for the current demo; other currencies only after multi-currency ledger support). Minor units per currency. Rounding rules. FX quotes with source, timestamp and spread, posted as balanced ledger entries through an FX position account.
- [ ] Locale support: `en-GH` and `en-US` formats for dates, numbers and addresses, using a message catalogue so more languages can be added.
- [ ] Country-specific onboarding rules in config (ID types, address formats, required documents).
- [ ] US-style features only through a licensed sponsor bank or payment provider: account and routing numbers, ACH-style transfers, wire details, card issuing. Build them behind `PaymentProvider` and `CardIssuerProvider` adapters with simulated versions.
- [ ] Per-country feature flags and per-country legal pages. Cross-border transfers need sanctions screening (provider adapter) and purpose-of-payment fields.
- [ ] Data residency note in `docs/RISKS.md`.

## 6. What a licence or partnership involves (confirm each with a lawyer)

- United States (future work only): qualified legal review of charter or sponsor arrangements, applicable state licensing, AML and sanctions obligations, consumer disclosures, privacy requirements, and PCI DSS scope. No claim of charter, insurance, regulator approval, or partnership without a verified written record.
- Any future real operation: company registration, a compliance officer, written policies, independent audits, and penetration testing.

## 7. Definition of done

- Lint, tests, build and `compliance:check` pass.
- Money and permission changes have failing-case tests.
- Every page works at 360 px, by keyboard, and with a screen reader.
- README progress section and `docs/RISKS.md` updated.
- The pull request lists changes, tests and remaining work.

## 8. Prompt to paste into the VS Code agent

> You are building PM Finance, a fictional US-style student simulation, not an operating bank. First read AGENTS.md and docs/BUILD_PLAN.md completely and follow the rules in section 0, including the honesty rules, without exception. Execute the workstreams in this order: A, B, C, then D, then E, F, G, H, and finally section 5. Use one Git branch per workstream. For each workstream write a short plan, implement every checklist item, add the tests named in the plan, run `pnpm run lint`, `pnpm test`, `pnpm run build` and `pnpm run compliance:check`, fix what fails, update the README progress section, and summarise what is done and what remains. Do not start the next workstream until the current one passes. Ask me before destructive migrations. Never remove the simulation status notice or add charter, insurance, regulator, or partner claims unless `site.ts` holds a verified record.