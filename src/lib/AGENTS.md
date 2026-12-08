# Fiscal reading and collection
- Load invoice metadata through all pages; collect DF-e sequentially through the existing authorized operation until the persisted cooldown or lack of progress, never reset NSU or batch manifestation.
- Preserve the original XML and issuer calendar date in invoice viewing helpers; parse only after hydration and reject external entities, so fiscal content stays read-only and safe.

- Map invoice problem choices through invoiceProblemEvent and persist conclusive consent via fiscal_manifestation_approval before connectorCommand; only owner-approved unknown purchase or total refusal can send a recipient event.
