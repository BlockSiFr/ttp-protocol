/**
 * Explicit topology candidate-path enumeration. This discovers paths in the
 * caller-supplied topology graph only; it does not infer live routes.
 */
const arr = (v) => Array.isArray(v) ? v : [];
const validId = (v) => typeof v === 'string' && v.trim().length > 0;

export function enumerateNetworkPaths(topology, { source, destination, maxDepth = 16, maxPaths = 100 } = {}) {
  if (!topology || typeof topology !== 'object') throw new TypeError('topology must be an object');
  if (!validId(source) || !validId(destination)) throw new TypeError('source and destination IDs are required');
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 64) throw new TypeError('maxDepth must be 1..64');
  if (!Number.isInteger(maxPaths) || maxPaths < 1 || maxPaths > 1000) throw new TypeError('maxPaths must be 1..1000');
  const nodes = new Map();
  for (const n of arr(topology.nodes)) {
    if (!n || !validId(n.id)) throw new TypeError('topology nodes require IDs');
    if (nodes.has(n.id)) throw new Error('Duplicate topology node: ' + n.id);
    nodes.set(n.id, n);
  }
  if (!nodes.has(source) || !nodes.has(destination)) return { paths: [], gaps: [{ code: 'ENDPOINT_NOT_IN_TOPOLOGY', missing: [source,destination].filter((id) => !nodes.has(id)) }], truncated: false, scope: 'DECLARED_TOPOLOGY_ONLY' };
  const edges = arr(topology.edges), adjacency = new Map(), gaps = [];
  edges.forEach((e, i) => {
    if (!e || !validId(e.from) || !validId(e.to)) { gaps.push({ code: 'INVALID_EDGE', index: i }); return; }
    if (!nodes.has(e.from) || !nodes.has(e.to)) { gaps.push({ code: 'EDGE_ENDPOINT_MISSING', index: i, from: e.from, to: e.to }); return; }
    const list = adjacency.get(e.from) ?? []; list.push(e); adjacency.set(e.from, list);
  });
  const paths = [], truncated = { value: false };
  function walk(id, ids, pathEdges) {
    if (paths.length >= maxPaths) { truncated.value = true; return; }
    if (id === destination) {
      paths.push({ nodeIds: ids, edges: pathEdges, hops: pathEdges.length,
        evidenceQuality: pathEdges.every(e => e.status === 'verified') ? 'VERIFIED_EDGE_DECLARATIONS' :
          pathEdges.some(e => e.status === 'tested' || e.status === 'observed') ? 'PARTIALLY_SUPPORTED' : 'DECLARED_ONLY',
        caveat: 'Path is a candidate within supplied topology data, not a live route or reachability proof.' });
      return;
    }
    if (pathEdges.length >= maxDepth) return;
    for (const edge of adjacency.get(id) ?? []) {
      if (ids.includes(edge.to)) continue;
      walk(edge.to, [...ids, edge.to], [...pathEdges, edge]);
      if (paths.length >= maxPaths) { truncated.value = true; return; }
    }
  }
  walk(source, [source], []);
  return { paths, gaps, truncated: truncated.value, source, destination, scope: 'DECLARED_TOPOLOGY_ONLY', topologyCoverage: topology.coverage ?? null,
    limitation: 'Candidate paths are derived solely from declared edges. Missing links, routing, NAT, stateful behavior, dynamic resolution, and live reachability are not inferred.' };
}
