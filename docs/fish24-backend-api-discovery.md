# Fish24 backend/API discovery — draft, 2026-11-13

## Confirmed inputs and boundaries

- Owner supplied Fish24Script.sql; inventory is in fish24-legacy-schema-inventory.md.
- Old backend source is unavailable.
- New and old applications must operate concurrently against the same database.
- No SQL was executed and no database migration is authorized by this analysis.
- Existing approved Fish24 business rules remain the target behavior. Legacy column names do not override those rules.
- Discounts remain postponed until backend implementation and project completion. Preserve existing discount history; deferral does not authorize deleting or zeroing historical amounts.

## Observations and candidate domain mapping

All associations below are candidates unless explicitly listed as declared foreign keys in the inventory. Names alone do not establish semantics, uniqueness, ownership or lifecycle.

| Domain | Existing objects | Evidence/gap |
|---|---|---|
| Identity/access | Accounts, Roles, RolePermissions | Accounts has one RoleId; new UI supports multiple roles. Username is required nvarchar(11), but no exported unique constraint. Password encoding, Code meaning, role and permission codes unknown. |
| Profiles | AccountInformation, AccountLawFirm, AccountInvoiceIssuance, AccountFinancialManager, AccountNotification | AccountId relationships and one-to-one uniqueness are not declared. Type/IssueType/notification enum meanings unknown. |
| Employers/workshops/employees | Workshops, EmployeeAccess, EmployeeDocuments | Employee membership/access uses mobile in several places; OwnerAccountId is nullable. No explicit general workshop-membership table found. Do not infer all employees from document recipients. |
| Upload/distribution | Documents, EmployeeDocuments | Original paths, page count, expiry and deletion flags exist. No explicit original byte size, distribution completion timestamp or selected plan column. Documents.InvoiceId is required but lacks FK. |
| Wallet/payments | Transactions | Debit/Credit are bigint; IsPaid, optional DocumentId/InvoiceId and two tracking fields exist. No dedicated balance table found. Balance formula, manual/automatic provenance and concurrency protocol unknown. |
| Receipts/formal invoices | Invoices, InvoiceDetails, IssuedInvoices | Multiple representations; Transactions.InvoiceId references Invoices, while IssuedInvoices.TransactionId has no FK. Exact formal/receipt mapping must be established before issuing/exporting real financial data. |
| VAT/pricing | ValueAdded, Pricing | Dates and IsRemoved exist, with float monetary/percentage fields. IssuedInvoices has stored amounts but no explicit VAT-setting/rate reference. InvoiceDetails has PricingId and stored breakdown. |
| Tickets | Tickets, TicketMessages | Status/RoleId/Type codes unknown. No ticket title column, one binary Appendix per message, no explicit attachment name/type or referral history. Tickets.EmployerId is int whereas Accounts.Id is bigint. |
| News/comments | Articles, ArticleCategories, ArticleLikes, ArticleVisits, Comments | Articles has exactly one category FK; UI requires multiple categories. Categories lack explicit active flag. Comments has one reply. State and IsRemoved meanings need confirmation. |
| SMS | ShortMessages | EmployerId optional; no sender, origin or provider result fields. Cannot reliably distinguish manual internal SMS from OTP/automatic messages using this schema alone. |
| Subscribers | AccountNotification, Feeds | IsFeedMember and a separate mobile-only Feeds table both exist. Approved UI currently uses email-newsletter preference. Do not equate these sources or merge them without clarification. |
| Notifications | Alerts, AlertViews | Sender, optional workshop/recipient and viewer present; delivery/target semantics and uniqueness unverified. |
| Geography | Provinces, Counties, Cities | Parent IDs exist without exported FKs. IsRemoved needs semantic mapping; Counties allows NULL. |
| FAQ/settings/contact | FrequentlyQuestions, Setting, Messages | FAQ has no ordering field. Setting includes issuer/accounting/bank/OTP/training settings. Messages resembles contact submissions but this is unconfirmed and does not automatically authorize a new UI module. |
| Deferred discounts | CountDiscounts, CountDiscountDetails, TimeDiscounts, Coupons | Inventory only; no new functionality or recalculation. |

## Shared-database coexistence design proposal

1. Introduce a legacy compatibility layer behind domain API contracts. Angular must not bind directly to legacy table rows or numeric enum guesses.
2. Start read-only on a restored test copy. Check live object inventory, duplicates, missing parents, NULL conventions and date/amount representations with bounded read-only diagnostics before proposing constraints.
3. Preserve current table/column names, types, flags, identifiers, numbering and existing historical financial values. No blanket float-to-decimal migration, cascade changes, new uniqueness rules or status reinterpretation while old writers remain active.
4. Consider separately named extension tables for new-only metadata (multiple categories, attachment metadata, referral history, idempotency and immutable snapshots). These are proposals, not approved migrations. Every extension requires an explicit behavior when the old application edits/deletes its parent or never populates the new fields.
5. Do not blindly backfill multi-role identity, missing mobile associations, receipt ownership, UTC timestamps, manual SMS origin or VAT snapshots. Mark unknown legacy mappings in migration diagnostics, resolve before enabling dependent operations.
6. Cross-application writes are the principal blocker. New API idempotency and transactions alone cannot guarantee no double debit or numbering collision if old code follows a different protocol. Define write ownership per operation and an agreed cutover/coexistence mechanism before enabling payments, invoice issuance and distribution in both applications.
7. Any new-only audit log records new-API activity only; it must not be represented as a complete history of old-application writes. Do not add triggers or tracking to the live database without separately evaluating compatibility and operational impact.

## Proposed API shape (not a finalized specification)

- Versioned domain resources under `/api/v1`; split authentication, accounts/workshops, documents/distribution, wallet/transactions, formal invoices, tickets, content, settings and reports.
- Explicit command endpoints for business transitions, e.g. document payment/distribution, ticket close/reopen/referral and formal invoice issuance. Generic CRUD must not bypass business rules.
- Server-side ownership and role enforcement; permissions and enum mappings must come from verified contracts. Never return Password, OTP/Code or raw filesystem paths in list/detail DTOs.
- List requests separate applied main filters from column searches, sorting and pagination. Summary totals use main filters only. Ordinary Excel uses main filters plus selected columns; specialized exports retain their fixed 45/16/16 schemas and ignore table-only controls. Pricing/subscribers have no main filter per approved UI.
- IDs and tracking identifiers must preserve identity without JavaScript integer precision loss. Treat large IDs as strings at the boundary. Phone/identity/postal/official-number strings preserve available zeros; lost historical zeros cannot be reconstructed from int columns without an agreed display rule.
- Money returned under explicit rial field names. Preserve stored invoice amounts; do not recompute issued history. Determine legacy float conversion/rounding only after examining actual distributions and approving the rule.
- Define legacy timezone and timestamp semantics before mapping datetime values. API instants/date-only ranges and Jalali display/report boundaries must be separate concepts.
- Use stable error codes for validation, conflict, forbidden and insufficient balance, with user-facing Persian messages. Add request identifiers and deliberate retry semantics for commands.
- Define consistency separately for database payment state and external file/SMS work. A proposed durable job/outbox design can resume processing without duplicate charges, but the exact payment/distribution failure and compensation contract needs approval before implementation.

## Delivery order

1. Discovery: enum dictionary, financial identity mapping, legacy behavior and cross-application write ownership; repeatable read-only diagnostics on a restored copy.
2. API foundation: authentication compatibility, authorization, ownership, error/pagination conventions and environment/deployment contract. Framework/hosting choice still open.
3. Read-only integrations: profiles/reference lists, existing lists and exact exports once their mappings are verified. Compare responses against legacy outputs.
4. Low-risk writes: approved profile/content/ticket operations, with additive metadata and explicit old/new compatibility tests.
5. Financial/document commands: immutable receipts/invoices, locked used tariffs/VAT rules, payment idempotency, wallet reconciliation, file access and distribution recovery. Enable only after shared-writer contract is demonstrated.
6. Reports and external services: use authoritative events, then SMS/provider/payment adapters, operational monitoring and staged rollout.
7. Final integration acceptance: old/new interoperability, concurrent commands, retries, failures, export reconciliation, ownership boundaries and persistence after restart. Discounts stay outside these phases.

## Questions still requiring evidence

Immediate business questions:
- Can financial writes be assigned to one application at a time during coexistence, or must both perform charge/debit/issuance/distribution simultaneously?
- Can a restored database copy and sanitized examples/legacy UI observations be used for discovery without working on the production database?
- What do Invoices vs IssuedInvoices represent, and which field is the official invoice number shown in the legacy UI?

Follow-up discovery (do not ask the user for every item at once): role/permission/status codes; password and OTP compatibility or a reset strategy; Username/mobile identity and duplicates; date timezone; authoritative wallet formula and payment status; sequence use and invoice number formatting; meaning of IsRemoved; subscriber source; document files/storage and ownership; legacy SMS classification; attachment format; deployment constraints and external providers. Empty schema export cannot answer these.

## Acceptance of this discovery step

All 39 table definitions and 6 declared relationships inventoried. This is a draft based on schema plus owner answers, not a completed API contract, executed migration or verified production behavior. Next step is closing the shared-write and financial mapping questions, not coding assumed business rules.
