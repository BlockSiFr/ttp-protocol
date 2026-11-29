# Cisco and Palo Alto network policy adapters

The adapters normalize read-only network-policy exports into the existing PCTR Enterprise Consequence Graph. They do not create a second graph or calculus, connect to devices, push policy, or replace the vendor enforcement plane.

## Supported input contracts

The first increment accepts normalized JSON exports.

### Cisco ASA / IOS-style ACL export

```js
import { normalizeCiscoAclExport } from '@blocksifr/pctr';
const model = normalizeCiscoAclExport({ hostname: 'edge-fw-01', acls: [{ name: 'OUTSIDE-IN', entries: [{ line: 10, action: 'permit', protocol: 'tcp', source: 'any', destination: '10.0.4.12', service: '443' }, { line: 20, action: 'deny', protocol: 'ip', source: 'any', destination: 'any' }] }] }, { sourceId: 'cisco-api:edge-fw-01', capturedAt: new Date().toISOString() });
```

### Palo Alto PAN-OS normalized security-rule export

```js
import { normalizePaloAltoSecurityExport } from '@blocksifr/pctr';
const model = normalizePaloAltoSecurityExport({ device: 'pa-5220', rules: [{ name: 'allow-app-to-db', action: 'allow', source: ['app-subnet'], destination: ['db-subnet'], from: ['trust'], to: ['db'], application: ['postgres'], service: ['tcp-5432'] }] });
```

These are adapter input contracts, not claims that arbitrary Cisco running-config text or raw PAN-OS XML is parsed. A source-specific API/CLI collector must retrieve and map the vendor response into these contracts. Credentials and secrets must remain outside the normalized model.

## Evidence and graph semantics

- Each export receives a SHA-256 snapshot digest and an observed evidence record.
- Every generated relationship references that evidence record and is marked observed.
- An active permit/allow rule creates a PCTR action and an explicit ACCESS_GRANTED outcome. The action identifier intentionally uses a grant verb so existing classifyAction logic classifies it as ACCESS_GRANTED.
- Wildcard source, destination or service raises modeled severity to CRITICAL; otherwise it is HIGH.
- Active deny rules are represented as declared controls, not verified mitigations. They are not assumed to mitigate a particular allow path without rule-order, scope and traffic analysis.
- Disabled allow rules do not create executable actions. Boolean true and string true/yes are treated as disabled.
- Action, rule and outcome identifiers are namespaced by vendor and device to prevent collisions when multiple firewalls use the same rule names.
- Scope is always declaredComplete=false. A single device export cannot establish enterprise-wide coverage.
- The resulting model remains OPEN until CFAV probes, policy-order analysis, traffic observations and independent evidence support stronger claims.

## What this increment does not do

- No direct Cisco or PAN-OS API/SSH collection or credential handling.
- No parsing of raw running-config, XML, or vendor-specific policy bundles.
- No NAT resolution, object-group expansion, address/service resolution, shadow-rule analysis, first-match evaluation, zone-route topology, or effective-path calculation.
- No live traffic correlation, session inspection, or enforcement.
- No claim that a deny rule blocks a specific causal path.

These are deliberate boundaries. The next increments should add source-specific collectors and semantic resolution, then CFAV validation of effective paths. NullEdge can consume the resulting evidence-backed graph as an independent consequence authority while Cisco and Palo Alto remain the enforcement systems.
