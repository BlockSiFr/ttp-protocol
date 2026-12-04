import { resolveRoute } from './router.mjs';

// Planning only. Caller-supplied inventory is not cryptographic evidence.
// Never call protect(), issueAuthority(), or an effect from this module.
const own = (o, k) => o != null && Object.hasOwn(o, k);
const validId = (v) => typeof v === 'string' && v.length > 0;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => Array.isArray(v) && v.every(validId);

export function evaluateContinuity(baseline, inventory, policy) {
  if (!object(inventory) || !object(inventory.nodes) || !object(inventory.edges) ||
      !object(inventory.dependencies) || !object(policy) ||
      !strings(policy.approvedAlgorithms) || !strings(policy.prohibitedAlgorithms)) {
    throw new TypeError('Explicit node, edge, dependency inventory and approved/prohibited algorithm lists required');
  }
  const approved = new Set(policy.approvedAlgorithms);
  const prohibited = new Set(policy.prohibitedAlgorithms);
  const eligible = new Set((baseline.admissible ?? []).map(c => c.routeId));
  const candidates = (baseline.candidates ?? []).map(c => {
    const reasons = [];
    const reject = (code, location, dependency = null) => reasons.push({code, location, dependency});
    if (c.admissible !== true || !eligible.has(c.routeId)) reject('BASE_ROUTE_REJECTED', c.routeId);
    const path = c.path;
    if (!strings(path) || path.length < 2) reject('INVALID_ROUTE_PATH', c.routeId);
    else {
      const check = (table, key, location) => {
        if (!own(table, key) || !strings(table[key])) {
          reject('MISSING_DEPENDENCY_COVERAGE', location); return;
        }
        // An empty list is an explicit model assertion, not verified absence.
        for (const id of table[key]) {
          const d = own(inventory.dependencies, id) ? inventory.dependencies[id] : null;
          if (!object(d) || !strings(d.algorithms) || d.algorithms.length === 0) {
            reject('UNKNOWN_DEPENDENCY', location, id); continue;
          }
          if (d.state !== 'available') reject('DEPENDENCY_NOT_AVAILABLE', location, id);
          // Every listed primitive is mandatory: no OR/fallback or downgrade.
          for (const algorithm of d.algorithms) {
            if (!approved.has(algorithm) || prohibited.has(algorithm))
              reject('ALGORITHM_NOT_ALLOWED', location, id);
          }
        }
      };
      for (const node of path) check(inventory.nodes, node, 'node:' + node);
      for (let i=1; i<path.length; i++) {
        const key=JSON.stringify([path[i-1],path[i]]);
        check(inventory.edges,key,'edge:' + key);
      }
    }
    return {routeId:c.routeId,path,baselineAdmissible:c.admissible===true,
      baselineRejections:c.rejections??[],modeledEligible:reasons.length===0,reasons};
  });
  const byId = new Map(candidates.map(c=>[c.routeId,c]));
  // Preserve the existing router's ranking, never rehabilitate a rejected route.
  const selected = (baseline.admissible??[]).map(c=>byId.get(c.routeId))
    .find(c=>c?.modeledEligible)??null;
  return {schema:'urn:blocksifr:pctr:continuity-plan:0.1',
    evidenceState:'MODELED',executionAuthorized:false,
    decision:selected?'MODELED_ROUTE_AVAILABLE':'NO_MODELED_ROUTE',
    action:baseline.action??null,selected,candidates,
    nextStep:selected?'INDEPENDENT_REATTESTATION_AND_FRESH_RUNTIME_AUTHORITY_REQUIRED':'BLOCK_OR_REESTABLISH_TRUST'};
}

export function planContinuity(graph, action, inventory, policy, routeOptions={}) {
  return evaluateContinuity(resolveRoute(graph, action, routeOptions), inventory, policy);
}
