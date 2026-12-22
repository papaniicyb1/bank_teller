# PM Finance Student Simulation Ground Plan

Dec 3, 2026 · @Andrews

This ground plan is a historical foundation document. The current product scope is
the fictional US-style, USD-only student simulation in
[BUILD_PLAN.md](./BUILD_PLAN.md). PM Finance is not a financial institution and
does not provide real financial services.

Build one Next.js application with three separated areas (public website, customer portal, and staff admin) on one PostgreSQL database. Use fictional customers and simulated USD amounts only.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript | Pages and server logic in one project |
| Styling | Tailwind CSS + shadcn/ui | Consistent, professional components |
| Database | PostgreSQL | Reliable transactions for money |
| ORM | Prisma | Typed queries and migrations |
| Login | Auth.js + one-time code (OTP) | Sessions, roles, second factor |
| Validation | Zod + React Hook Form | Same rules in browser and server |
| Tables and charts | TanStack Table + Recharts | Statements and dashboards |
| Testing | Vitest + Playwright | Money logic and full user flows |
| Hosting | Vercel + a managed PostgreSQL | Simple deployment from GitHub |

## User roles

| Role | Area | Can do |
| --- | --- | --- |
| Visitor | Public | Browse, use calculators, apply for an account |
| Customer | Portal | Manage own accounts, pay, transfer, request services |
| Teller | Admin | Record deposits and withdrawals, look up customers |
| Customer service | Admin | Handle tickets, update customer details |
| Loan officer | Admin | Review and recommend loans |
| Branch manager | Admin | Approve large transactions, loans and new accounts |
| Compliance officer | Admin | Review identity checks, flagged activity, audit logs |
| Super admin | Admin | Manage staff, roles, products and settings |

## Project structure

```
bank-system/
  prisma/            schema.prisma, seed.ts
  src/
    app/
      (public)/      marketing pages
      (auth)/        login, register, reset
      portal/        customer pages
      admin/         staff pages
      api/           route handlers
    components/      ui, public, portal, admin
    server/
      services/      ledger, transfers, loans, kyc
      auth/          sessions, permissions
    lib/             db, validation, money, utils
    middleware.ts    route protection
  tests/
  docs/
```

## Database tables

| Table | Key fields |
| --- | --- |
| User | email, phone, passwordHash, role, status |
| Customer | userId, fullName, dateOfBirth, address, kycStatus |
| Staff | userId, staffNumber, branchId |
| Branch | name, code, location |
| AccountProduct | name, type, interestRate, fees, minimumBalance |
| Account | number, customerId, productId, branchId, status, balance |
| Transaction | reference, type, status, initiatedBy, idempotencyKey |
| LedgerEntry | transactionId, accountId, debit, credit |
| Beneficiary | customerId, name, bank, accountNumber |
| Card | accountId, last4, type, status, limits |
| Loan | customerId, amount, rate, term, status |
| LoanRepayment | loanId, dueDate, amount, paidAt |
| Approval | requestType, makerId, checkerId, decision |
| Ticket | customerId, subject, status, assigneeId |
| Notification | userId, message, readAt |
| AuditLog | actorId, action, target, ipAddress, createdAt |

## Money and security rules

- Store money as integer cents, never as floating-point numbers.
- Every transaction writes balanced debit and credit ledger entries inside one database transaction.
- Never edit or delete a posted transaction. Correct it with a reversal.
- Use an idempotency key so a double click cannot send money twice.
- Lock the account row while checking and changing its balance.
- Require maker-checker: one staff member creates, a different one approves.
- Check permissions on the server for every request, not only in the menu.
- Hash passwords with Argon2 or bcrypt, require OTP, rate-limit logins and expire idle sessions.
- Keep secrets in `.env.local`, never in GitHub. Use only fake customer data.

## Public website pages

Every public page shares a header (logo, menu, Log in, Open account) and a footer (contacts, legal links, demo notice).

| Page and route | Sections, top to bottom |
| --- | --- |
| Home `/` | Hero with two buttons · quick links · account types · loans · digital banking features · exchange rates · security tips · news |
| About `/about` | Story · mission and values · leadership · milestones |
| Personal banking `/personal` | Savings, current and fixed deposit cards · comparison table · requirements · apply button |
| Business banking `/business` | Business accounts · payroll and collections · business loans · enquiry form |
| Loans `/loans` | Loan types · eligibility · repayment calculator · required documents · apply |
| Cards `/cards` | Card types · features and fees · how to request |
| Digital banking `/digital` | Portal features · how to register · safety advice · FAQs |
| Rates and fees `/rates` | Interest rates · fee table · exchange rates · currency converter |
| Branches `/branches` | Search · branch list · map · opening hours |
| News `/news`, `/news/[slug]` | Article list and filters · article page · related news |
| Help `/help` | Searchable FAQs · fraud reporting · contact options |
| Contact `/contact` | Form · phone and email · head office |
| Open account `/open-account` | Steps: product · personal details · ID upload · review · reference number |
| Track application `/application-status` | Reference and OTP form · status timeline |
| Legal `/privacy`, `/terms`, `/security` | Policy text · last updated date |

## Customer banking portal pages

Shared layout: sidebar (bottom bar on phones), top bar with notifications and profile, and an idle-timeout warning.

| Page and route | Page structure |
| --- | --- |
| Login `/login` | Email or customer ID · password · forgot password link |
| Verify `/verify` | OTP boxes · resend timer |
| Register `/register` | Verify account number and phone · OTP · set password |
| Reset `/reset-password` | Identify · OTP · new password |
| Dashboard `/portal` | Total balance · account cards · quick actions · recent transactions · spending chart · alerts |
| Accounts `/portal/accounts` | Account list with type, number, balance and status |
| Account detail `/portal/accounts/[id]` | Balance summary · filters · transaction table · download statement |
| Transfer `/portal/transfer` | Own, same-bank or other-bank tabs · form · review · OTP · receipt |
| Beneficiaries `/portal/beneficiaries` | Saved list · add, verify and remove |
| Bills and airtime `/portal/payments` | Categories · biller form · mobile money (simulated) · history |
| Scheduled `/portal/scheduled` | Upcoming and recurring payments · pause or cancel |
| Transactions `/portal/transactions` | Search · date and type filters · table · receipt panel |
| Statements `/portal/statements` | Account and period picker · PDF and CSV download |
| Cards `/portal/cards` | Card visual · freeze · limits · request or replace |
| Loans `/portal/loans` | Active loans · repayment schedule · apply · application status |
| Savings goals `/portal/goals` | Goal cards with progress · create · fund |
| Support `/portal/support` | New ticket · ticket list · message thread |
| Notifications `/portal/notifications` | List · mark as read · preferences |
| Profile `/portal/profile` | Personal details · identity status · change requests |
| Security `/portal/security` | Password · OTP settings · active devices · login history |

## Bank administration pages

Shared layout: role-based sidebar, global customer search, branch name, pending-approvals badge. List pages use filters, a table and a detail view.

| Page and route | Page structure | Main users |
| --- | --- | --- |
| Staff login `/admin/login` | Staff ID · password · OTP | All staff |
| Dashboard `/admin` | Key figures · transaction volume chart · pending work · alerts | All staff |
| Customers `/admin/customers` | Search · table · add customer | Teller, service |
| Customer profile `/admin/customers/[id]` | Tabs: details, accounts, cards, loans, documents, tickets, activity | Teller, service |
| Applications `/admin/applications` | Queue · applicant data · documents · approve, reject or query | Service, manager |
| Identity checks `/admin/kyc` | ID viewer · checklist · decision and reason | Compliance |
| Accounts `/admin/accounts` | List · open · freeze · close | Service, manager |
| Teller desk `/admin/teller` | Find account · deposit or withdraw · receipt · end-of-day balance | Teller |
| Transactions `/admin/transactions` | Monitor · filters · detail · request reversal | Manager, compliance |
| Approvals `/admin/approvals` | Pending requests · before and after values · approve or reject | Manager |
| Loans `/admin/loans` | Pipeline by stage · assessment · schedule · arrears | Loan officer, manager |
| Cards `/admin/cards` | Requests · issue · block · replace | Service |
| Support `/admin/tickets` | Queue · assign · reply · close | Service |
| Fraud alerts `/admin/alerts` | Flagged activity · case notes · outcome | Compliance |
| Reports `/admin/reports` | Date range · deposits, loans, transactions · export | Manager |
| Audit log `/admin/audit` | Read-only searchable log | Compliance |
| Products `/admin/products` | Account and loan types · rates · fees | Super admin |
| Branches `/admin/branches` | Branch records and assignments | Super admin |
| Staff and roles `/admin/staff` | Staff list · invite · permissions matrix | Super admin |
| Website content `/admin/content` | News, FAQs, exchange rates editor | Super admin |
| Settings `/admin/settings` | Limits · approval thresholds · notification templates | Super admin |

## Build phases

Build in this order and finish each check before moving on.

1. **Foundation:** project, Tailwind, layouts, database, seed data. Done when all three areas load.
2. **Public website:** all marketing pages and calculators. Done when it works well on a phone.
3. **Login and roles:** registration, OTP, route protection. Done when a customer cannot open admin pages.
4. **Accounts and ledger:** products, accounts, deposits, withdrawals. Done when debits always equal credits.
5. **Customer portal:** dashboard, transfers, statements. Done when repeated or overdrawn transfers are rejected.
6. **Administration:** applications, identity checks, approvals, audit log. Done when nobody can approve their own request.
7. **Services:** cards, loans, bills, tickets, notifications.
8. **Hardening and launch:** tests, security review, backups, deployment, demo accounts.

## VS Code setup

Install Node.js (LTS), Git, PostgreSQL and these extensions: ESLint, Prettier, Tailwind CSS IntelliSense, Prisma, GitLens.

```bash
npx create-next-app@latest bank-system --typescript --tailwind --eslint --app --src-dir
cd bank-system
npm install prisma @prisma/client zod react-hook-form recharts @tanstack/react-table
npx prisma init
code .
```

Commit to GitHub after each working feature, using one branch per phase.

## First prompt for your VS Code assistant

```
Read docs/groundplan.md. Build Phase 1 only: the folder structure, three layouts
(public, portal, admin), the Prisma schema and seed data with fake customers.
Store money as integer cents. Explain your plan before editing files,
then run lint and a build and fix any errors.
```

Export this document as Markdown and save it as `docs/groundplan.md` so the prompt can read it.
