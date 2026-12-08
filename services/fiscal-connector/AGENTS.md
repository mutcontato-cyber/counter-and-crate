# Fiscal connector architecture
- Keep this Node service isolated from the hosted Worker bundle; A1 outbound client TLS requires a real Node runtime.
- The app signs requests only after active company-role checks; encrypt A1, password and XML with authenticated company/CNPJ/environment scope to prevent tenant crossover.
- Persist a unique CNPJ/environment cursor and lease; never reset the NSU or SEFAZ cooldown when replacing or removing a certificate, to prevent consumption blocks.
- Atomically commit documents and the cursor, and acknowledge XML only after the caller-authorized invoice RPC persists it; retries must not lose invoices.
- Automatic collection must never manifest, emit or move stock; send only Science of Issuance (210210), Unknown Operation (210220) or Operation Not Performed (210240) on an individually owner-approved, HMAC-signed request, persisting consent and the correlated SEFAZ response before reporting success.
- Keep manifestation state per company/CNPJ/environment/key, share the tenant lease with certificate changes and collection, and never reset the distribution NSU or cooldown after an event.
- Deploy one replica with local persistent SQLite storage; horizontal scaling requires a transactional shared store and distributed locks first.
- Never log request bodies, certificates, passwords, encryption keys or invoice XML; keep external responses data-free unless the HMAC caller was verified.

- Keep conclusive recipient attempts in recipient_attempts with encrypted justification/request/receipt; block resend or type changes after non-rejected outcomes and check the same tenant lease before approving, so uncertain events never become duplicate fiscal declarations.
- Never delete received documents when removing or replacing a certificate; the NSU is never rewound, so deleted documents would be lost permanently.

- Store the NFC-e CSC encrypted in the connector per company/CNPJ/environment (nfce_csc), owner-only, never returned to the app; only its ID is shown.
- NFC-e: one document per sale reference; uncertain results are never re-sent with a new number, and production emission stays blocked until a homologation NFC-e is authorized.
