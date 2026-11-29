# Candidate network topology paths

`enumerateNetworkPaths(topology, options)` enumerates bounded, loop-free candidate paths from declared source to destination IDs. The caller provides the topology node and edge sets. Output includes paths, edge metadata, hop counts, declared-edge evidence quality, truncation, and structural gaps.

It is not a routing engine or live network discovery. Edge `status` is descriptive; verified labels are not independently authenticated by this function. No path found means no path in the supplied graph, not proof of network isolation.

## Example
```js
enumerateNetworkPaths(topology, { source: 'segment:users', destination: 'asset:db', maxDepth: 12, maxPaths: 100 })
```

## Limits
No automatic collection, route/NAT computation, interface bindings, cloud route tables, dynamic DNS, tunnel discovery, or probing. Feed candidate paths into `analyzeNetworkPath` for bounded policy composition and CFAV for external validation.
