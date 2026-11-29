# Candidate network path policy analysis

`analyzeCandidateNetworkPaths` joins declared topology enumeration and multi-boundary static policy evaluation. Topology edges can carry `snapshotId`, `aclName`, `fromZone`, and `toZone`; the caller supplies a snapshot map and flow. Each candidate is evaluated independently. A missing snapshot yields INDETERMINATE.

The summary counts candidate outcomes and records whether enumeration was truncated. Interpretation labels are scoped to the declared topology and evaluated snapshots only. An allowed candidate is not live reachability proof; denied enumerated candidates do not establish isolation when topology enumeration is incomplete or truncated.

No collector, route discovery, NAT engine, or probing is implemented.
