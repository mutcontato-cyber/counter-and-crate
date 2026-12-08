# Fiscal approval UI
- Keep each science approval dialog bound to one summary key, company and environment; remount the summary view when scope changes so pending UI never approves a different invoice.
- Use the existing authenticated fiscalConnector operation; only owners may approve and closing/cancelling the dialog must never submit an event.
- Never call a batch or automatic manifestation operation, confirm purchases, promise immediate XML availability or change stock from this view.
- Display invoice calendar dates from their XML offset without timezone shifts; read XML after hydration as escaped text and preserve every field and product, so fiscal source content is never executable or rewritten.
- Fetch all summary pages and distinguish missing XML from empty products, so a summary never claims to contain an unavailable full invoice.

- Display invoice parties through InvoiceIdentity/InvoiceParties using the original XML fields; keep issuer and recipient names separate and mark missing trade names explicitly to avoid misidentifying a business.
- Use InvoiceTradeName for missing names in summaries and XML details; query the exact public CNPJ only after hydration, prefer original XML names and label the external current registration without rewriting fiscal data.

- Use FiscalProblemActions for per-invoice problems and two-step owner approval of recipient events; route partial wrong/missing/damaged deliveries only to internal occurrences, never label a recipient event as issuer cancellation or promise no penalties.
