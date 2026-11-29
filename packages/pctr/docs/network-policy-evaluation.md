# Network policy evaluation and CFAV evidence intake

This increment adds a bounded static evaluator and a CFAV probe evidence intake helper to the read-only Cisco/Palo Alto normalization adapters.

## Static evaluation

`evaluateNetworkPolicy(snapshot, flow)` evaluates the first matching rule in the normalized snapshot. The flow requires source, destination, protocol and destinationPort. Cisco ACLs are ordered by line within each ACL; when multiple ACLs exist, the caller must select `aclName`. PAN-OS rules retain export order. The evaluator supports IPv4 exact/CIDR matching, exact named address objects, recursively expanded address groups, numeric ports/ranges, TCP/UDP-prefixed services, service objects/groups, zones and application selectors.

Results are `ALLOW`, `DENY` or `INDETERMINATE`. `INDETERMINATE` is intentional: NAT, unresolved objects/services, PAN-OS application-default, user/schedule conditions, and other unsupported semantics must not be treated as permission. A static `ALLOW` is not a live reachability claim.

## CFAV probe evidence

`recordNetworkProbe(model, probe)` appends externally collected probe evidence with status `tested`. When the caller supplies a matched normalized rule ID and the probe observed reachability, the helper attaches a tested evidence edge to that rule's consequence path. It never promotes evidence to `verified`. A CFAV runner must independently execute the probe, preserve raw evidence, and provide its digest, timestamp, target and flow.

## Current boundaries

- The adapters accept normalized JSON input contracts. They do not yet retrieve live Cisco or PAN-OS configurations through APIs/SSH, nor parse raw Cisco running-config or PAN-OS XML.
- The evaluator does not compute routes, interface attachment, multi-firewall path composition, NAT translation, dynamic/FQDN objects, identity/user policy, schedules, security profiles, or application-default port mappings.
- Cisco ACL selection must be supplied explicitly when more than one ACL is present. The evaluator does not infer interface/direction bindings.
- A `DENY` is the result of this bounded static model, not proof of effective blocking. A `reachable` probe is evidence of the tested flow at the tested time, not proof of downstream data/business impact.
- No policy is modified and no firewall enforcement API is called.

## Intended control path

1. Collect configuration through an approved read-only vendor credential and retain the unmodified export.
2. Normalize the export into the PCTR enterprise graph with source identity, capture time and snapshot digest.
3. Resolve supported address/service references and statically evaluate candidate flows. Keep unsupported constructs `INDETERMINATE`.
4. CFAV independently probes the effective path from an authorized test point and records tested evidence.
5. Reconcile network reachability with application, identity, data and business-process consequences in the existing Enterprise Consequence Graph.
6. BlockSiFr Control consumes the reconciled result for ALLOW, CONSTRAIN, STEP_UP, ESCALATE, THROTTLE, DENY or REVOKE. Cisco/Palo Alto remain enforcement endpoints.

Index before compute. Authority before execution. Receipt after every decision.