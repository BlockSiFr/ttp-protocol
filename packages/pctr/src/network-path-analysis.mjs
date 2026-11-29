/**
 * Composes bounded static policy evaluations across an explicitly declared
 * sequence of network boundaries. The caller owns topology/path discovery.
 * This is not routing, NAT, or live-reachability proof.
 */
import { evaluateNetworkPolicy } from './network-analysis.mjs';

const supported = new Set(['ALLOW', 'DENY', 'INDETERMINATE']);
const nonempty = (v) => typeof v === 'string' && v.trim().length > 0;

export function analyzeNetworkPath(path, flow) {
  if (!Array.isArray(path) || path.length === 0) throw new TypeError('path must be a non-empty array');
  if (!flow || typeof flow !== 'object') throw new TypeError('flow must be an object');
  const ids = new Set();
  const evaluations = [];
  for (let i = 0; i < path.length; i++) {
    const boundary = path[i];
    if (!boundary || !nonempty(boundary.id) || !boundary.snapshot) {
      throw new TypeError(`Each path boundary requires id and snapshot (index ${i})`);
    }
    if (ids.has(boundary.id)) throw new Error(`Duplicate path boundary id: ${boundary.id}`);
    ids.add(boundary.id);
    const result = evaluateNetworkPolicy(boundary.snapshot, {
      ...flow,
      ...(boundary.aclName ? { aclName: boundary.aclName } : {}),
      ...(boundary.fromZone ? { fromZone: boundary.fromZone } : {}),
      ...(boundary.toZone ? { toZone: boundary.toZone } : {})
    });
    if (!supported.has(result.decision)) throw new Error('Evaluator returned unsupported decision');
    evaluations.push({ boundaryId: boundary.id, position: i, decision: result.decision,
      reason: result.reason ?? null, matchedRuleId: result.matchedRuleId ?? null,
      matchedRule: result.matchedRule ?? null });
    if (result.decision !== 'ALLOW') break;
  }
  const terminal = evaluations.at(-1);
  const complete = evaluations.length === path.length && evaluations.every((e) => e.decision === 'ALLOW');
  return {
    decision: terminal.decision === 'DENY' ? 'DENY' : complete ? 'ALLOW' : 'INDETERMINATE',
    status: complete ? 'ALL_DECLARED_BOUNDARIES_STATICALLY_ALLOW' :
      terminal.decision === 'DENY' ? 'DECLARED_PATH_BLOCKED_AT_BOUNDARY' : 'PATH_EVALUATION_INCOMPLETE',
    evaluatedBoundaryCount: evaluations.length,
    declaredBoundaryCount: path.length,
    evaluations,
    limitation: 'Only the explicitly supplied boundary sequence and snapshots were evaluated. This does not establish route existence, topology completeness, NAT behavior, live reachability, or downstream impact.'
  };
}
