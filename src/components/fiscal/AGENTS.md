# Fiscal approval UI
- Keep each science approval dialog bound to one summary key, company and environment; remount the summary view when scope changes so pending UI never approves a different invoice.
- Use the existing authenticated fiscalConnector operation; only owners may approve and closing/cancelling the dialog must never submit an event.
- Never call a batch or automatic manifestation operation, confirm purchases, promise immediate XML availability or change stock from this view.