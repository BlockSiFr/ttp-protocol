# Experimental hybrid continuity inventory proof

The inventory proof signs exact UTF-8 JSON bytes using both Ed25519 and ML-DSA-65 with Node platform cryptography. Verification requires separately pinned public keys, expected tenant and challenge, a bounded freshness window, and both signatures. It cannot issue execution authority. A signed assertion does not establish inventory completeness, live cryptographic state, or authorization.

Run the dedicated test on Node 24.8 or later (current patched Node 24 recommended):

```sh
REQUIRE_PQC=1 node --test packages/pctr/tests/continuity-proof.test.mjs
```

Ordinary legacy Node CI retains compatibility and skips the hybrid-only case if unavailable; the dedicated qualification invocation must fail if ML-DSA is absent.

The relying party must generate and track a unique challenge, manage trusted keys and revocation, validate the inventory schema and actual observations, and consume challenges according to its own replay policy. This proof is an experimental inventory-only profile, not a standardized hybrid signature container, an RFC JOSE implementation, an HSM integration, or a FIPS module-validation claim. Existing authority and receipt formats are unchanged. No evidence renewal or actual route enforcement is performed.
