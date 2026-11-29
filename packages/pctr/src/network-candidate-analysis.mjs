import { enumerateNetworkPaths } from './network-topology.mjs';
import { analyzeNetworkPath } from './network-path-analysis.mjs';

/**
 * Enumerates declared candidate paths and composes static policy results where
 * each topology edge references a policy snapshot by snapshotId.
 */
export function analyzeCandidateNetworkPaths({ topology, source, destination, snapshots = {}, flow, maxDepth = 16, maxPaths = 100 } = {}) {
  if (!flow || typeof flow !== 'object') throw new TypeError('flow is required');
  const discovery = enumerateNetworkPaths(topology, { source, destination, maxDepth, maxPaths });
  const results = discovery.paths.map((candidate, index) => {
    const missing = candidate.edges.filter(edge => !edge.snapshotId || !snapshots[edge.snapshotId]);
    if (missing.length) return { candidatePathIndex: index, candidate, decision: 'INDETERMINATE',
      reason: 'PATH_EDGE_POLICY_SNAPSHOT_MISSING', missingSnapshotIds: missing.map(e=>e.snapshotId ?? null) };
    const boundaries = candidate.edges.map(edge => ({ id: edge.id ?? edge.from + '->' + edge.to,
      snapshot: snapshots[edge.snapshotId], aclName: edge.aclName, fromZone: edge.fromZone, toZone: edge.toZone }));
    if (!boundaries.length) return { candidatePathIndex: index, candidate, decision: 'INDETERMINATE', reason: 'ZERO_BOUNDARY_PATH' };
    return { candidatePathIndex: index, candidate, ...analyzeNetworkPath(boundaries, flow) };
  });
  return { source, destination, candidatePathCount: discovery.paths.length, truncated: discovery.truncated,
    topologyGaps: discovery.gaps, candidateResults: results,
    summary: { staticallyAllowedCandidates: results.filter(r=>r.decision==='ALLOW').length,
      deniedCandidates: results.filter(r=>r.decision==='DENY').length,
      indeterminateCandidates: results.filter(r=>r.decision==='INDETERMINATE').length,
      anyStaticAllow: results.some(r=>r.decision==='ALLOW'),
      allCandidatesEvaluated: !discovery.truncated },
    interpretation: results.some(r=>r.decision==='ALLOW') ? 'AT_LEAST_ONE_DECLARED_CANDIDATE_PATH_STATICALLY_ALLOWED' :
      results.length && results.every(r=>r.decision==='DENY') && !discovery.truncated ? 'ALL_ENUMERATED_CANDIDATES_DENIED_WITHIN_DECLARED_TOPOLOGY' :
      'PATH_ANALYSIS_INCOMPLETE_OR_NO_STATIC_ALLOW',
    limitation: 'This analyzes declared candidate topology and policy snapshots only. It does not prove routing, topology completeness, effective NAT, or live reachability.' };
}
