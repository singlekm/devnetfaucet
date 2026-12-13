# Mergercast private Devnet faucet (Netlify mode)

An isolated Netlify deployment for one Frinstazone test grant. The original fork and its Vercel/GitHub/KV routes are not deployed by this mode. The Netlify project base is this directory; run `npm ci` and deploy using local `netlify.toml`.

- `FAUCET_PUBLIC_KEY` and `FAUCET_RECIPIENT`: Devnet public addresses.
- `FAUCET_SENDER_KEY`: base64 encoding of a dedicated 64-byte Ed25519 keypair, set as a Functions-only production secret. Never use a regular wallet key.
- `FAUCET_CODE_SHA256`: SHA-256 digest of a random 48-hex-character private claim code. The raw code is not stored by the app.
- The faucet sends 0.05 Devnet SOL to exactly one configured recipient, after an explicit claim with the code. A conditional write permits one claim and stores the signed transaction before broadcast. Unknown or expired claims need operator review and do not auto-resend.
- Fund the dedicated source with test SOL only. Deploying this fork does not mint SOL or bypass any upstream faucet's limits.
