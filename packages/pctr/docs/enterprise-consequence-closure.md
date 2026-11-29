# Enterprise Consequence Closure (PCTR extension)

This increment extends the existing PCTR Consequence Space Calculus. It does not create a second calculus or claim complete enterprise discovery.

## What it adds

- Typed enterprise entities alongside PCTR principals, agents, tools and actions.
- Explicit causal relationships across identities, applications, services, data assets, network boundaries, infrastructure, physical assets, business processes and external parties.
- Bounded causal-path traversal from actions to explicit consequence/outcome nodes.
- Separate provenance states for inferred, declared, observed, tested and verified relationships. A `verified` edge label is insufficient by itself: the referenced evidence record must also exist and be `verified`.
- Control-to-consequence links with verification evidence.
- Coverage gaps for missing domains, unresolved endpoints, unmapped actions, unverified paths and traversal limits.
- Reconciliation between PCTR's inferred action consequence/severity and at least one explicit enterprise outcome on a causal path.
- An intentionally conservative closure status: `EVIDENCE_BOUNDED_CLOSED` means the supplied model passed its declared checks. It does not prove that the real enterprise is complete or free of unknown consequences.

## Example

```js
import { analyzeEnterpriseConsequenceClosure } from '@blocksifr/pctr';

const result = analyzeEnterpriseConsequenceClosure({
  scope: {
    expectedDomains: ['identity', 'network', 'data', 'operations'],
    sourceSystems: ['cmdb', 'iam', 'firewall-manager', 'data-catalog'],
    declaredComplete: false
  },
  entities: [
    { id: 'vendor:acme', type: 'external_party', domain: 'identity' },
    { id: 'api:edge', type: 'application', domain: 'network' },
    { id: 'db:customers', type: 'data_asset', domain: 'data' }
  ],
  actions: [{ id: 'customers.export', domain: 'data', dataClass: 'confidential' }],
  relationships: [
    { from: 'vendor:acme', to: 'api:edge', kind: 'calls', evidenceStatus: 'observed' },
    { from: 'api:edge', to: 'customers.export', kind: 'can_reach', evidenceStatus: 'tested' }
  ],
  controls: [],
  evidence: []
});

console.log(result.status); // OPEN
console.log(result.gaps);   // explicit coverage and verification work remaining
```

## Relationship semantics

Only these edge kinds are traversed as causal/reachability edges:
`causes`, `triggers`, `affects`, `modifies`, `exposes`, `executes_on`,
`calls`, `routes_to`, `reads_from`, `writes_to`, `sends_to`, `can_reach`.

A generic `depends_on`, `owns`, `connected_to` or `administers` relationship is not automatically treated as causation. Add a specific causal edge only when the model and evidence support it.

Controls connect to a consequence/outcome with `prevents`, `mitigates`, `constrains` or `detects`. A control counts as verified only when both the control node and its referenced evidence are marked `verified`. Causal paths follow the same evidence rule: every traversed edge must reference an existing `verified` evidence record, and its edge status must also be `verified`.

An action's PCTR-inferred consequence is not treated as proof of an enterprise outcome. Closure remains `OPEN` until an explicit causal path reaches an outcome whose consequence class matches the inferred class and whose severity is not lower than the inferred severity.

## Current boundary

This module analyzes a supplied model. It does not yet discover live enterprise assets, ingest Cisco/Palo Alto configurations, perform temporal simulation, prove absence of unknown paths, or change firewall policy. Those require source-specific discovery adapters, evidence attestors, CFAV probes and separately authorized enforcement adapters.
