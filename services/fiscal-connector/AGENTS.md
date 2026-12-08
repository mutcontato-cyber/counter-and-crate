# Fiscal connector architecture
- Keep this Node service isolated from the hosted Worker bundle; A1 outbound client TLS requires a real Node runtime.
- The app signs requests only after active company-role checks; encrypt A1, password and XML with authenticated company/CNPJ/environment scope to prevent tenant crossover.
- Persist a unique CNPJ/environment cursor and lease; never reset the NSU or SEFAZ cooldown when replacing or removing a certificate, to prevent consumption blocks.
- Atomically commit documents and the cursor, and acknowledge XML only after the caller-authorized invoice RPC persists it; retries must not lose invoices.
- Never manifest, emit or move stock from this collector; fiscal consent and stock approval remain explicit in the app.
- Deploy one replica with local persistent SQLite storage; horizontal scaling requires a transactional shared store and distributed locks first.
- Never log request bodies, certificates, passwords, encryption keys or invoice XML; keep external responses data-free unless the HMAC caller was verified.
