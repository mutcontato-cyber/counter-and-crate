# Deployment rules
- Build an isolated copy with NITRO_PRESET=node-server; never change the Lovable publish target for VPS deployment, so both environments remain independently deployable.
- Bind supervised app/connector ports to localhost and expose HTTPS through Nginx; never send certificates or login credentials over public HTTP.
- Keep Cloud data and authorization intact; never substitute publishable keys for unavailable administrative credentials or claim affected admin operations work externally.
- Keep environment files root-only and out of source archives; generated encryption material must be transferred privately, never printed.
- Preserve certificate storage, NSU and keys across upgrades; use consistent SQLite backups and keep keys separate to support recovery.
- Fiscal service rules remain in services/fiscal-connector/AGENTS.md; the VPS supports individually owner-approved science, unknown operation and operation not performed; issuer cancellation, confirmation and issuance remain absent.

- Keep VPS administrative operations behind the authenticated Cloud operations bridge; dispatch validated inputs to shared server-only helpers, never call server functions from server functions or export managed administrative credentials.
- Mirror public CDN assets at their original paths on the VPS; keep product and invoice photos private in Cloud storage.
- Keep fiscal TLS verification enabled; add extra certificate chains only from the official CA after verifying their signatures against existing trusted roots, scoped to the fiscal service so event connectivity never weakens other services.
- Keep extra SEFAZ CA roots in /etc/mutpdv-ca (755/644) referenced by NODE_EXTRA_CA_CERTS; /etc/mutpdv is root-only, so the mutpdv service user cannot read certificates there and event TLS fails.
- Send recovery mail from the VPS over its own SMTP (password base64 in the root-only env file); fetch the one-time token from the Cloud bridge with an Ed25519-signed request whose private key exists only on the VPS, and let other hosts relay through /api/public/recovery-mail, so nobody else can obtain a token and every host sends the same branded mail.
- RECOVERY_BRIDGE_URL points recovery tokens at the stable preview-build bridge because the owner does not publish on Lovable hosting; sign-in bridging still uses CLOUD_OPERATIONS_URL.
