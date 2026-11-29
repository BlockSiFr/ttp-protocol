# Multi-boundary network path composition

`analyzeNetworkPath(path, flow)` composes the bounded static results from the existing `evaluateNetworkPolicy` evaluator across an explicit, ordered list of network boundary snapshots.

Each path entry requires a stable boundary `id` and `snapshot`; optional `aclName`, `fromZone`, and `toZone` selectors are applied to the flow at that boundary. The function stops on the first DENY or INDETERMINATE and reports per-boundary results and matched-rule identities.

## Interpretation
- `ALLOW`: every boundary in the caller-supplied sequence statically allowed the flow. It does not prove the path exists or is complete.
- `DENY`: a supplied boundary denied the flow under the bounded evaluator.
- `INDETERMINATE`: the sequence could not be fully evaluated. It is not permission.

## Limits
The caller supplies topology and sequence. No route discovery, topology graph traversal, NAT, stateful return-flow analysis, dynamic objects, live reachability, or consequence propagation is implemented here. Results are not enforcement and should not be used as a standalone authorization decision. CFAV evidence and enterprise consequence reconciliation remain required.

