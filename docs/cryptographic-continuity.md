# Cryptographic continuity planning (experimental)

This additive PCTR extension evaluates declared cryptographic dependencies after the existing TTP/PCTR route checks. It does not change protected execution, issue authority, perform signature verification, or migrate keys.

## Run from the repository

```sh
node packages/pctr/bin/continuity.mjs pctr.json invoice.read inventory.json crypto-policy.json
node --test packages/pctr/tests/continuity.test.mjs
```

Inventory example (replace all node identifiers with actual PCTR graph IDs and include every node and adjacent edge):

```json
{
  "nodes": {"principal:local": [], "agent": ["signer"], "tool": [], "invoice.read": []},
  "edges": {"[\"principal:local\",\"agent\"]": [], "[\"agent\",\"tool\"]": [], "[\"tool\",\"invoice.read\"]": []},
  "dependencies": {"signer": {"state": "available", "algorithms": ["ML-DSA-65"]}}
}
```

Policy example:

```json
{"approvedAlgorithms":["ML-DSA-65"],"prohibitedAlgorithms":["Ed25519","ES256","RS256"]}
```

This example is a hypothetical policy, not a declaration that classical cryptography has been universally compromised. Every dependency algorithm listed is mandatory. A missing node, edge, dependency, unavailable state or unapproved algorithm rejects a modeled route. An empty dependency array means the inventory author declares no dependencies at that location; completeness and provenance are not independently verified. The original PCTR route rank is preserved after additional exclusions.

Results are always MODELED, with executionAuthorized=false. Exit code 0 means a modeled candidate exists, 3 means none exists, and 2 means invalid input or an error. A modeled candidate must undergo independent re-attestation, fresh action-bound authority and effect-boundary enforcement before use.

## Integration gates

U01: repository contracts reviewed; inventory completeness still pending.
U02: provider-neutral policy vocabulary prototype; actual cryptographic provider interfaces pending.
U03: TTP proof format and independent verifier changes pending.
U04: read-only cryptographic route planner proposed; runtime enforcement intentionally untouched.
U05: inventory contract available; CBOM/OpenTrust ingestion and customer UI pending.
U06–U10: independent reauthorization, receipt renewal, end-to-end integration, packaging and qualification pending.

No private keys, secrets or proprietary verification methodology belong in this feature. Do not interpret a modeled route as production readiness.
