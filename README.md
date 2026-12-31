<p align="center">
  <img src="assets/banner.svg" alt="Invoice Processing: every vendor invoice checked, explained and decided before payment" width="100%" />
</p>

<p align="center">
  <img alt="Bun" src="https://img.shields.io/badge/runtime-Bun-111418?style=flat-square" />
  <img alt="TypeScript" src="https://img.shields.io/badge/language-TypeScript%20strict-2563eb?style=flat-square" />
  <img alt="Next.js" src="https://img.shields.io/badge/web-Next.js%2016-111418?style=flat-square" />
  <img alt="Redis" src="https://img.shields.io/badge/queue-BullMQ%20and%20Redis-dc382d?style=flat-square" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-322%20passing-059669?style=flat-square" />
</p>

# Invoice Processing

An accounts payable workspace that reads vendor invoice PDFs, checks every one against company records, and returns a clear decision with the reasons: **Approve**, **Hold** or **Reject**. The AI only reads the document. Fixed, testable rules make every decision.

## Contents

1. [Problem statement](#1-problem-statement)
2. [The solution in brief](#2-the-solution-in-brief)
3. [Primary edge cases](#3-primary-edge-cases)
4. [How we approached it](#4-how-we-approached-it)
5. [How an invoice moves through the system](#5-how-an-invoice-moves-through-the-system)
6. [Architecture](#6-architecture)
7. [The 15 decision rules](#7-the-15-decision-rules)
8. [Tech stack](#8-tech-stack)
9. [Product tour](#9-product-tour)
10. [Downloadable report](#10-downloadable-report)
11. [Traceability and audit trail](#11-traceability-and-audit-trail)
12. [What we achieved](#12-what-we-achieved)
13. [How it helps a business](#13-how-it-helps-a-business)
14. [Current limitations](#14-current-limitations)
15. [Run it yourself](#15-run-it-yourself)
16. [API reference](#16-api-reference)
17. [Project structure](#17-project-structure)

---

## 1. Problem statement

A mid-size company receives hundreds of vendor invoices every month, all by email and all as PDFs. Someone on the accounts payable team opens each one, finds the matching purchase order in a spreadsheet, checks whether the numbers line up, and decides what to do. The work is repetitive and slow, and a tired person makes expensive mistakes.

The invoices make it harder:

| Difficulty | What it looks like in practice |
| --- | --- |
| Inconsistent layouts | Every vendor formats an invoice differently. Some PDFs carry readable text, others are scanned images. |
| Ambiguous content | Line items may be itemised or bundled. Tax may be embedded or shown separately. A PO reference may be explicit or only implied. |
| Missing information | The invoice number, date or a clear total can be absent. |
| Imperfect matching | A vendor may split one PO into several invoices. Amounts may be close to the PO but not exact. |
| Real financial risk | Duplicate invoices, changed bank accounts and over-billed POs lead to money leaving the company by mistake. |

**The task:** take any invoice as input and produce a clear, reasoned decision, with every step in between visible to the person who has to trust it.

## 2. The solution in brief

The workspace takes one invoice or a batch of up to 50, runs each through five visible stages, and gives every invoice one of three outcomes.

| Outcome | Meaning | What the user does |
| --- | --- | --- |
| **Approve** | Every required check passed. | Release for payment. |
| **Hold** | A person must look. | Open the invoice, read the reasons, then approve, reject or ask the vendor for a correction. |
| **Reject** | The invoice must not be paid. | Do not pay. Reply to the vendor using the drafted email. |

Three principles shape the whole product:

- **The AI reads, the code decides.** A language model extracts fields from the PDF. It never approves, holds or rejects anything. Only the rules in `backend/src/rules/` decide.
- **Every conclusion is explained.** Each failed check shows the value found on the invoice next to the value expected, the rule behind it, and what to do next.
- **When in doubt, a person decides.** Missing data, unreadable documents and AI failures all end in a Hold, never in an automatic approval.

## 3. Primary edge cases

Four situations behave very differently from the happy path. Each has a bundled sample and an automated test.

| Edge case | Sample file | What the system shows | Recommended next action |
| --- | --- | --- | --- |
| **Scanned invoice with no invoice number** | `02-scan-no-number.pdf` | Hold. The document is flagged as a scan, the missing field is named, and the other checks still run and are listed as passed, failed or skipped. | An email draft asks the vendor for a numbered invoice. |
| **Disguised duplicate** | `03-duplicate.pdf` | Reject. `INV/45` and `INV-0045` are shown side by side, both normalised to `INV45`, with the earlier approved record. | Do not pay. Reply to the vendor and point to the earlier invoice. |
| **Split PO overrun** | `04-split-po.pdf` | Hold. The panel lists the PO total, the amount already approved, the tolerance, the available limit, this invoice and the excess. | The buyer amends the PO or disputes the excess. |
| **Changed bank account** | `05-bank-change.pdf` | Hold with a fraud flag. The account on the invoice is shown beside the account on file. | Call the vendor on the number on file, never a number printed on the invoice. |

The happy path, `01-clean.pdf`, is approved with all 15 checks passing.

With the four above, these make 15 edge cases covered by automated tests. The Help page lists them all.

| # | Further case | Result |
| --- | --- | --- |
| 5 | Quantity above the PO across split invoices | Hold |
| 6 | Tax above the PO rate | Hold |
| 7 | Total exactly at the approval limit | Passes |
| 8 | Total one rupee above the limit | Hold for manager |
| 9 | Two faults on one invoice | Both listed, strictest wins |
| 10 | Same file twice in one batch | First approved, second rejected |
| 11 | Held invoice uploaded again | Hold as possible duplicate |
| 12 | Corrected copy after a correction request | Checked normally |
| 13 | Receipt or proforma invoice | Reject or hold |
| 14 | Corrupt file in a batch | Held, batch finishes |
| 15 | AI timeout | Retried, then held |

## 4. How we approached it

| Decision | Why |
| --- | --- |
| AI reads, rules decide | A language model is good at reading messy layouts and poor at being accountable. Rules are repeatable, testable and explainable to an auditor. |
| Send the PDF itself to the model | Scans need no separate OCR step. Text PDFs are also compared against their own text layer, which catches misreads. |
| Evidence for every field | The model must return the exact words it read for each value. A value it cannot find stays empty. The prompt forbids guessing and treats any instruction inside a PDF as data, never as a command. |
| Money as integer paise | Floating point is never used for amounts. All sums, tolerances and limits are exact. Screens show rupees with Indian grouping. |
| Run every check, always | A check never stops the others. An invoice with two faults shows both, so nobody fixes one problem only to meet the next. |
| Strictest result wins | Reject beats Hold, and Hold beats Approve. A skipped required check blocks approval. |
| One decision at a time per PO | A single decision worker processes invoices in upload order, so two invoices can never spend the same PO balance together. |
| Safe to retry | Extraction retries with backoff, and decision jobs can run twice without changing the result. One bad file never stops a batch. |
| A human stays in charge | Holds go to a review queue, fraud risks first. Overriding a rule needs a name and a note, and a fraud hold also needs a phone verification tick. |

## 5. How an invoice moves through the system

<p align="center">
  <img src="assets/flow.svg" alt="Animated overview of the six stages an invoice passes through" width="100%" />
</p>

1. **Upload.** A finance user drops one or many PDFs on the upload screen and enters a name and email. The API checks each file for type, size and the PDF signature, then stores the batch and the files in Redis.
2. **Queue.** Each invoice becomes a job on the extraction queue. Jobs run two at a time under a rate limit, and a job carries up to four invoices so the AI provider is called less often.
3. **Read.** The worker reads the text layer of each PDF. A scan with no text is rendered to an image so the vision model can read it.
4. **Extract.** The AI returns the invoice fields together with the exact words it saw. The reply is validated against a strict schema. If it fails the schema, the call is retried once, and then the invoice is held for a person.
5. **Validate.** Code cleans the values. Amounts become exact paise, dates become ISO dates, and GSTIN and IFSC codes are tidied. A value that cannot be parsed becomes empty but keeps its evidence.
6. **Match and decide.** The decision worker walks the batch in upload order and runs all 15 rules against the vendor list, purchase orders, earlier invoices and limits. The strictest finding becomes the outcome.
7. **Explain.** The result screen shows the decision in one sentence, what to do next, every check with its status, the values side by side, the fields with the words read from the document, and a drafted email to the vendor.
8. **Review.** A person works the review queue. Approve, reject and request correction are recorded with the reviewer name and a note, and each action is applied through the same decision queue so balances stay correct.
9. **Report.** At any time the whole run can be downloaded as a formal PDF.

## 6. Architecture

The system has an intake layer, an extraction layer, a decision layer, and a review layer, all backed by Redis through repository interfaces.

<p align="center">
  <img src="assets/architecture.png" alt="Architecture diagram: invoice intake, extraction, decision, review and results, and platform services" width="100%" />
</p>

| Layer | Responsibility | Where it lives |
| --- | --- | --- |
| Intake | Accepts batches, validates files, creates jobs | `backend/src/routes`, `controllers`, `services/batch.service.ts` |
| Extraction | Reads PDFs, calls the AI, cleans and validates the result | `workers/extract.worker.ts`, `services/groq-extractor.ts`, `utils/clean-extraction.ts` |
| Decision | Runs the 15 rules and combines them into one outcome | `rules/`, `services/decision.service.ts`, `workers/decide.worker.ts` |
| Review and results | Manual decisions, re-runs, queue, dashboard and report | `services/review.service.ts`, `controllers/`, `services/report.service.ts` |
| Platform | Environment, Redis, queues, shared utilities | `config/`, `queues/`, `utils/`, `repositories/` |
| Web app | Upload, live run view, result page, dashboard, settings, help | `frontend/src` |

## 7. The 15 decision rules

Every rule runs on every invoice. Each returns a pass, a fail with severity, or a skip with the reason.

| # | Rule | Outcome when it fails | What it protects against |
| --- | --- | --- | --- |
| 1 | `DOC_RECEIPT` | Reject | Paying a receipt, which is proof of an earlier payment |
| 2 | `DOC_NOT_INVOICE` | Hold | Paying a proforma invoice, a credit note or another document |
| 3 | `MISSING_FIELD` | Hold | Missing invoice number, date, vendor, total, bank account or IFSC |
| 4 | `TEXT_MISMATCH` | Hold | The AI misreading a number that is not in the PDF text |
| 5 | `INVALID_VALUE` | Hold | A zero or negative total, an unsupported currency code, a future date |
| 6 | `ARITHMETIC` | Hold | Items, charges, discount and tax that do not add up to the total |
| 7 | `UNKNOWN_VENDOR` | Hold | A vendor that is not approved, or a name and GSTIN that disagree |
| 8 | `BANK_MISMATCH` | Hold with fraud flag | A bank account or IFSC that differs from the vendor record |
| 9 | `DUPLICATE` | Reject | The same vendor and normalised invoice number as an approved invoice |
| 10 | `POSSIBLE_DUPLICATE` | Hold | A repeat of a held invoice, or the same vendor, total and date under another number |
| 11 | `PO_INVALID` | Hold | A missing, unknown or foreign PO, with a suggested likely PO |
| 12 | `ITEM_MISMATCH` | Hold | Items or rates beyond the PO, tax above the PO rate, or quantity above the PO counting approved invoices |
| 13 | `CHARGE_NOT_ALLOWED` | Hold | Delivery, packing or other charges the PO does not allow |
| 14 | `OVER_PO_LIMIT` | Hold | Total spend on a PO above its total plus tolerance |
| 15 | `ABOVE_APPROVAL_LIMIT` | Hold for a manager | A total above the approval limit |

The tolerance is the lower of 2 percent of the PO total and ₹1,000. The approval limit is ₹5,00,000. A total exactly equal to the limit passes. Both are editable on the Settings screen. Invoice numbers are normalised, so `INV-0045` and `INV/45` match. Item names match after ignoring case, punctuation and word order.

## 8. Tech stack

| Area | Technology | Purpose |
| --- | --- | --- |
| Runtime | Bun | Runs the API, workers, tests and scripts |
| Language | TypeScript in strict mode | Type safety across both apps, with no `any` |
| API | Express 5, Multer | HTTP routes and file uploads |
| Queues | BullMQ and Redis 7 | Extraction and decision queues, retries, rate limiting, storage |
| Validation | Zod 4 | Every request, environment value and AI reply |
| PDF handling | unpdf, pdf-lib, @napi-rs/canvas | Text layer reading, report generation, scan rendering |
| AI | Groq API (`gpt-oss-120b`, `gpt-oss-20b` fallback, `qwen3` vision for scans) | Field extraction only |
| Web app | Next.js 16, React 19 | Screens, live progress, dashboard |
| Styling | Tailwind CSS 4, Geist font | A consistent light and dark interface |
| Testing | `bun test`, Supertest, Testing Library, happy-dom | Unit, integration and interface tests |
| Quality | ESLint, Prettier, GitHub Actions | Lint, format, typecheck, test and build on every push |
| Delivery | Docker, Fly.io | One image runs Redis, the API with workers, and the web app |

## 9. Product tour

| Screen | What it offers |
| --- | --- |
| **Home** | A staircase overview of the seven steps an invoice goes through and who does each one. |
| **Upload** | One drop zone for single files and batches, bundled single samples that can be selected together, and ready-made sample mixes of 10 or 20 invoices. |
| **Live run** | Per-invoice progress, a count of queued, processing and decided invoices, and a link to the full result as each invoice finishes. |
| **Invoice result** | The decision and a one-sentence reason, what to do next, all 15 checks in one table, extracted fields beside the PDF preview, an email draft with a copy button, and the audit history. |
| **Review** | Approve, request correction or reject with a name and a note. A fraud hold also needs a phone verification tick. |
| **Dashboard** | Totals for all runs or for one selected run, a runs list with view and report buttons, a searchable list of every invoice, a Findings tab that ranks the rules that held or rejected the most invoices with the money behind them, and the review queue with fraud risks first. |
| **Settings** | Tolerance percent, tolerance cap and approval limit, plus a reset of the demo data. |
| **Help** | Plain-language explanations of outcomes, every check, every screen and the limits. |

## 10. Downloadable report

Any run can be downloaded as a formal PDF from the run page or the dashboard. The report has a branded title band, summary figures, and six boxed sections:

| Section | Content |
| --- | --- |
| 1. Run details | Run reference, submitter, upload time and invoice count |
| 2. Summary | Count and amount per outcome, with a total |
| 3. Findings and amount at risk | The rules that held or rejected the most invoices, the money behind each, and the vendors with the most problems |
| 4. Vendor records | One box per company: approved status, GSTIN, contact on file, outcomes, total and invoices |
| 5. Invoice register | One table row per invoice, with a coloured decision column |
| 6. Invoice details | One box per invoice: facts, amounts, how it was read, check counts, reason, next action, failed and skipped checks, and reviewer decisions |


## 11. Traceability and audit trail

Every outcome can be traced from the decision back to the document.

- **Evidence.** For each extracted value the system keeps the exact words read from the document, shown beside the PDF.
- **Stage events.** Read, extract, validate, match and decide are timestamped for every invoice.
- **Check results.** Each of the 15 checks is stored with its status, severity, found value, expected value and next action.
- **History.** Every system decision, re-run and human review is stored with the reviewer name, note, time and whether a rule was overridden.
- **Originals.** The uploaded PDF is kept and can be downloaded from the invoice page.

## 12. What we achieved

| Area | Result |
| --- | --- |
| Required samples | All five samples produce the expected outcome: approve, hold for a missing number, reject a duplicate, hold an overrun, hold a changed bank account. |
| Larger batches | A live batch of 50 generated invoices with known expected results matched on 47 of 50 using a free AI quota. Anything the AI could not read was held for a person, which is the safe fallback. |
| Layout variety | Eight sample PDFs with clearly different layouts, including scans, tables and centred and compact styles. |
| Test coverage | 322 automated tests: 200 backend tests, including full integration runs, and 122 interface tests. |
| Quality gate | Lint, format, typecheck, tests and build pass in CI for both apps with a real Redis service. |
| Responsiveness | The interface fits one screen on laptops with inner panels that scroll, and adapts to tablets and phones. It supports light and dark mode and keyboard use. |
| Deployability | A single container image runs the whole product, with a smoke test that checks all five samples against the live site. |

## 13. How it helps a business

**Faster invoice handling.** Clean invoices are checked in seconds and arrive at the approver already explained. AP staff spend their time on the exceptions, not on opening files and searching spreadsheets.

**Fewer costly payment errors.** Duplicate invoices, bank detail changes and over-billed purchase orders are caught by fixed rules before any payment is released. Because every check runs every time, the control does not depend on how tired or rushed a person is.

**Consistent policy.** Tolerances and approval limits live in one place. Every invoice is judged by the same rules, whoever is on shift.

**Fraud awareness.** A changed bank account is flagged as a fraud risk, shown beside the account on file, and cannot be approved without a recorded phone verification.

**Decisions people can trust.** Each result states what was found, what was expected and why it matters. A reviewer can see the exact words read from the document, so a second opinion takes minutes.

**Audit readiness.** Every decision, override and reviewer note is recorded with a time and a name. A run can be exported as a formal report for finance leads or auditors.

**Scales with volume.** Batches run in parallel within provider limits, and one problem file never blocks the rest of the batch.

## 14. Current limitations

| Limitation | Detail |
| --- | --- |
| AI provider quota | The free Groq tier limits requests per day and tokens per minute. Large batches can exhaust it. The five bundled samples keep working through a saved extraction, and other files are held for manual review. |
| Storage is small and temporary | Redis holds everything. A PDF is limited to 10 MB and a batch to 50 MB, and data is lost if Redis restarts on a free host. There is no long-term database. |
| Matching scope | The product performs two-way matching of an invoice to a purchase order. Goods receipt notes are not part of the check. |
| Demo reference data | Vendors, purchase orders and history are seeded sample data. There is no import from an ERP or procurement system yet. |
| Currency | INR, USD, EUR, GBP, AED, SAR, SGD, AUD, CAD, NZD, HKD, CHF, CNY, ZAR, JPY and KWD are read in their own precision. Currencies are never added together or converted: totals are listed per currency. The rupee approval limit and rupee POs are not compared with foreign invoices, so those checks are skipped and a person decides. Foreign vendors need no GSTIN, and IBAN and SWIFT are accepted for bank details. |
| Fuzzy duplicates | Duplicate detection covers exact normalised numbers and same vendor, total and date. A resubmission with a changed number, total and date is not caught. Near matches would also flag legitimate split invoices, so this is left to reviewers. |
| No sign-in | There are no user accounts or roles yet. The reviewer name is typed in and remembered in the browser. |
| No payment or ERP link | Approval marks an invoice ready for payment. It does not trigger a payment or post to an accounting system. |
| Email | The vendor email is drafted for copying. The product does not send email. |
| Language | The interface, rules and drafts are in English. |

## 15. Run it yourself

**Prerequisites:** [Bun](https://bun.sh), Docker (for Redis), and a [Groq](https://console.groq.com) API key.

```bash
# 1. Start Redis
docker compose up -d

# 2. Configure and start the API with its workers
cd backend
cp .env.example .env        # add GROQ_API_KEY and set RUN_WORKER=true
bun install
bun run dev

# 3. Start the web app, in a second terminal
cd frontend
bun install
bun run dev
```

Open http://localhost:3000. To confirm a healthy install, run `bun run smoke` in `backend` while the API is running. It uploads the five required samples and checks every outcome.

| Variable | Default | Purpose |
| --- | --- | --- |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection |
| `RUN_WORKER` | `false` | When `true`, the API process also runs the workers |
| `GROQ_API_KEY` | empty | AI provider key |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Main extraction model |
| `GROQ_FALLBACK_MODEL` | `openai/gpt-oss-20b` | Used when the main model is rate limited |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` | Reads scanned invoices |
| `EXTRACT_RATE_MAX` and `EXTRACT_RATE_DURATION_MS` | `12` per `60000` ms | Extraction rate limit |
| `EXTRACT_BATCH_SIZE` | `4` | Invoices sent in one AI request |
| `FRONTEND_URL` | `http://localhost:3000` | The only origin allowed by CORS |

**Quality checks.** Run `bun run verify` in `backend` and in `frontend`. It runs lint, format check, typecheck, tests and build.

**Deployment.** The root `Dockerfile` and `fly.toml` build one image that runs Redis, the API with workers, and the web app, with the web app forwarding `/api` calls to the API. Deploy with `fly launch`, `fly secrets set GROQ_API_KEY=...` and `fly deploy`, then run the smoke test against the public address with `API_URL=https://your-app.fly.dev bun run smoke`.

## 16. API reference

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/batches` | Upload 1 to 50 PDFs with a submitter name and email |
| `GET` | `/api/batches` | List runs with counts and amounts |
| `GET` | `/api/batches/:id` | Run detail with per-invoice status and stage events |
| `GET` | `/api/batches/:id/report` | Download the PDF report |
| `GET` | `/api/invoices` | List invoices, with search, decision and run filters and paging |
| `GET` | `/api/invoices/:id` | Invoice detail with checks, evidence, reviews and audit history |
| `GET` | `/api/invoices/:id/pdf` | The original PDF, add `?download=1` for an attachment |
| `POST` | `/api/invoices/:id/review` | Approve, reject or request a correction |
| `POST` | `/api/invoices/:id/rerun` | Run the checks again |
| `GET` | `/api/review-queue` | Held invoices, fraud risks first, then oldest |
| `GET` | `/api/dashboard` | Totals, for every run or for one run with `?batchId=` |
| `GET`, `PUT` | `/api/settings` | Read and change tolerance and approval limit |
| `GET`, `POST` | `/api/samples`, `/api/samples/run` | Bundled samples and ready-made sample mixes |
| `POST` | `/api/demo/reset` | Clear uploads and restore the seed data |
| `GET` | `/health` | Service and Redis health |

## 17. Project structure

| Path | Contents |
| --- | --- |
| `backend/src/rules` | One file per check, plus the decision combiner |
| `backend/src/services` | AI extraction, PDF reading, decision, review and report |
| `backend/src/workers` | Extraction and decision job processors |
| `backend/src/repositories` | Redis implementations behind interfaces |
| `backend/src/schemas` | Zod schemas for fields, findings and requests |
| `backend/data`, `backend/samples` | Seed vendors, purchase orders and history; sample PDFs and saved extractions |
| `backend/scripts` | Sample generator, 50-invoice batch generator and smoke test |
| `frontend/src` | Pages, components, hooks and the API client |
| `deploy`, `Dockerfile`, `fly.toml` | Single-image deployment |
| `assets` | README images |
