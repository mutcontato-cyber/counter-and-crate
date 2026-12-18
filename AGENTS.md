<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application structure
- Keep password recovery on public routes and authorize the reset form only after Auth validates a recovery link (root PASSWORD_RECOVERY listener); update the password without current_password and clear the recovery session afterward, so ordinary sign-in cannot bypass password-change checks.
- Recovery e-mail is sent only from the company's own domain (Hostinger SMTP on the VPS, link on mutpdv.com.br); never fall back to the Lovable/Supabase default sender — on failure the screen asks the user to retry. The owner does not use the published Lovable address as the site.
- Product import (/produtos/importar) reads PDF reports, XLSX and CSV in the browser with a preview before writing; it upserts by company_id+internal_code, never deletes, and only seeds stock where the balance is still zero (with an entrada movement). Assisted imports for a named owner account go through the signedProductImport cloud operation, accepted only with the domain server's signature, same trust as recoveryToken.
- Long lists (products, stock, suppliers, employees, invoices, audit, authorizations, payments) paginate in the browser through the shared TablePagination/usePagination (10/25/50/100 per page, resets on filter change); fiado keeps its server pagination. The product form shows the per-sale gain always: net of allocated expenses when computable, otherwise gross of purchase cost and sales tax labeled as before store expenses, with markup, break-even, target-margin suggested price and a price breakdown bar. Margin and sale price are two-way linked in the form (editing price/cost/tax updates the margin; editing the margin reprices), purchase/sale units are dropdowns from src/lib/product-units.ts, and the sold-by-weight switch forces the KG sale unit with per-kilo cost/price labels.
- Product listing is an index route with sibling create/edit routes; reuse ProductEditor so product forms can expand without modals.
- Store product photos in a private bucket using company/product folders and signed read URLs; existing company roles control access.
- Keep Brazilian document and phone masks in shared pure functions so all entry points use consistent formatting.
- Resolve NCM suggestions through a read-only server function using the official Siscomex catalog with bounded caching; keep classification search pure and never infer CEST or CBS/IBS/IS from NCM alone because taxation depends on the operation.
- Store shared CBS/IBS CST and cClassTrib separately from individual tax rates; use the official SVRS classification catalog without treating reductions as rates, and preserve legacy text without reinterpretation.
- Share a pure profit calculator between product forms and listing: price formation is cost + sales tax + target margin only — fixed-cost allocation never raises the sale price; fixed-cost percent per product defaults to 2.5% for every product regardless of item, manually editable per product including explicit 0% excluded (not a split of 100% among products); per-sale contribution = share percent applied to the gross profit of each single item sold (owner chose this 2026-12-17; no sales forecast and no stock divisor anywhere), result-after = gross profit minus that contribution, and the form also shows how many such sales cover the product monthly share; gross profit, contribution and result-after are shown separately): a manual share percent (stored in company_business_profiles.feature_overrides.expense_shares until products has a column; BusinessProfileEditor must preserve unknown override keys) takes its percent first and the remaining percent is split automatically among the other active products proportionally to purchase cost × units (full stock on hand, manual forecast only without stock); the form shows the share %, the R$/month and the per-sale amount passed to the customer, plus purchase cost as % of price, with no calculation-details section; sales tax comes from the company default in Finance unless the product overrides it; each product may have its own target margin used for a suggested price; apply the pricing tax percentage to sale revenue and label results as estimates.
- Define sidebar groups from the existing module registry, preserving capability filters and URLs; Finance links to its report and exposes recurring costs as a child without nesting existing content routes.
- Normalize missing company-context roles to an empty array in the shared useCompany hook, including cached responses, so session transitions cannot crash consumers or grant permissions.
- Render the brand mark through the shared BrandLogo component, which switches between the two CDN variants (original colors on light surfaces, light variant on dark surfaces), instead of the favicon or inline brand text so the logo stays readable on any background.

- Keep /pdv outside AppShell but under the existing auth guard; all POS writes use persisted, revision-locked carts through pdv_command, never client-owned cart state or legacy sale RPCs, to prevent authorization bypasses.
- Scope POS supervision to active owner/manager/fiscal roles and per-action company permissions in the database; consume approvals atomically against the exact session, sale token and revision, so concurrent supervisors cannot reuse them.
- Use private, data-free POS broadcasts to invalidate RLS-scoped queries; debounce refreshes and refetch on reconnect, so operators never receive other operators’ cart rows.
- Enforce one open session per operator with a database unique index and idempotent pdv_open; read register availability through the company-authorized data-free RPC rather than exposing other operators' sessions.
- Record fiado as a sale payment that creates a credit_receivables row inside pdv_command; freeze each store's simple daily interest/single late fee/grace terms on the debt and compute amounts in one SQL function mirrored by src/lib/credit.ts, so settings changes never rewrite old debts.
- Customer portal access is linked only through hashed single-use invites matching the customer's email (credit_claim); portal reads go through credit_list, never direct staff tables.
- Payment Center: payment_accounts status/verification is writable only by server code after real provider authentication (guard trigger); transactions and settlements are server-written only, and checkout lists institutions via checkoutAccounts, so nothing can appear connected or approved without the provider.
- Package Windows as an isolated Electron shell loading the published /pdv URL; keep credentials out of the package and require network access, because the app uses hosted authenticated services.

- Resolve company commercial profiles from the shared segment catalog plus validated overrides; keep one PDV and enforce enabled resources in database writes.
- Reuse products as the sellable catalog with explicit item_kind; persist kind on sale items and never move or count service stock.
- Store commercial entities in company-scoped commercial_records, validate typed same-company links and appointment conflicts, and snapshot selected names in persisted cart/sale context.
- Review POS requests through pdv_review with transactional locks; item adjustments use line-total amounts and exact cart revision, while finalized-sale cancellation binds the immutable sale ID.
- Store provider credentials only in payment_credentials (service_role only, no client policies); connect/test runs in server functions and only a provider 2xx marks an account connected.
- Card charges sent to Cielo enter a cart only with a transaction_id that a DB trigger on pdv_carts verifies (confirmed by the provider, same session, sale token, amount and modality, unused); the server confirms only PAID orders, so the client can never mark a card payment approved.
- Employees can sign in with a phone number: it maps to <digits>@tel.mutpdv.app via src/lib/login-id.ts; no SMS is involved.
- New employees keep a real auth email (password recovery) plus a unique employees.phone; phone sign-in goes through signInWithPhone server fn so emails are never exposed. Owner resets via resetEmployeeAccess (random password).
- All user-facing error alerts go through errMsg -> toPtBr (src/lib/error-pt.ts) so service messages show in pt-BR.
- Cashier/checker roles never enter the admin panel (_app guard via hasPanelAccess in src/lib/roles.ts); checkers use /conferencia, writes via role-checked RPCs.
- NF-e XML is parsed/validated in SQL (import_incoming_invoice); conference and stock entry only via role-checked RPCs with idempotency key nfe:<item id>.

- Deployment rules: deployment/ubuntu/AGENTS.md.
- Financial analysis (/financeiro, dashboard month cards) is accrual vs cash: revenue/gross profit belong to the sale month, later credit receipts only enter cash in the receipt month and never duplicate revenue; cancelled sales are excluded; pending/overdue receivables are risk exposure, not loss — recognized write-offs live in company_business_profiles.feature_overrides.credit_losses (preserve unknown override keys) and hit the result in the write-off month; product contribution in reports is the product configured percent (2.5% default, manual, or 0%) over gross profit actually sold in the period and is managerial only, never deducted twice from net profit; sale_items has no cost snapshot yet, so reports use current product_costs and say so.

- Windows cashier app lives in desktop/ (Electron shell opening https://mutpdv.com.br/pdv; operator login/open/close register identical to the site). Installer/portable .exe are built by .github/workflows/desktop-windows.yml on windows-latest; tag caixa-vX.Y.Z publishes the GitHub release. Admin monitoring/approvals stay in the browser (Monitorar caixas + Autorizações, realtime via usePdvLive) — never fork PDV logic into the desktop app.
- Live screen viewing: desktop app (v1.2.0+) keeps a native outbound WebSocket tunnel to wss://mutpdv.com.br/screen-relay (desktop/screen-tunnel.js; page only hands the session token via preload setScreenToken) and streams full-screen JPEG frames when an admin watches; relay in deployment/screen-relay/ runs on the VPS as mutpdv-screen (127.0.0.1:3300 behind nginx), authenticates both sides against the account service and only allows proprietario/gerente_geral/fiscal viewers from the same company; admins can record an operator screen indefinitely (until they stop it or the app closes): relay converts frames to MP4 under /var/lib/mutpdv/recordings/<company>/, served only to same-company supervisors via /screen-recordings, auto-deleted after 5 days. Staff are contractually aware of monitoring (owner 2026-12-17), so no in-app banner. Do not go back to WebRTC/realtime signaling — broadcast requests never reached the operator page in production.
