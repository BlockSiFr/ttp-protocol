import { classifyAction, severityRank } from './consequences.mjs';

// Enterprise Consequence Closure extends PCTR's existing action graph. It does not
// replace Consequence Space Calculus: it adds typed enterprise assets, explicit
// causal relationships, control links, evidence and honest coverage accounting.
//
// Input shape:
// {
//   scope: { expectedDomains?: string[], declaredComplete?: boolean },
//   entities: [{ id, type, domain?, criticality?, source?, metadata? }],
//   actions: [{ id, domain?, source?, ...classifyAction hints }],
//   consequences?: [{ id, class?, severity?, domain?, description? }],
//   controls?: [{ id, status?: 'declared'|'tested'|'verified', ... }],
//   relationships: [{ from, to, kind, evidenceId?, confidence? }],
//   evidence?: [{ id, status?: 'observed'|'tested'|'verified', ... }]
// }
//
// Causal traversal is deliberately allow-listed. A generic dependency or ownership
// edge is not silently treated as proof that one node causes another.

const CAUSAL_EDGE_KINDS = new Set([
  'causes', 'triggers', 'affects', 'modifies', 'exposes', 'executes_on',
  'calls', 'routes_to', 'reads_from', 'writes_to', 'sends_to', 'can_reach'
]);
const CONSEQUENCE_NODE_TYPES = new Set(['consequence', 'outcome']);
const CONTROL_EDGE_KINDS = new Set(['mitigates', 'constrains', 'prevents', 'detects']);
const REQUIRED_ENTITY_TYPES = [
  'identity', 'application', 'service', 'data_asset', 'network_boundary',
  'infrastructure', 'physical_asset', 'business_process', 'external_party'
];

const asArray = (value) => Array.isArray(value) ? value : [];
const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

function addNode(nodes, node, expectedType) {
  if (!node || !nonEmpty(node.id)) throw new TypeError(`Every ${expectedType} requires a non-empty id`);
  if (nodes.has(node.id)) throw new Error(`Duplicate enterprise node id: ${node.id}`);
  nodes.set(node.id, { ...node, type: expectedType });
}

export function buildEnterpriseConsequenceGraph(model = {}) {
  const nodes = new Map();
  const edges = [];
  const invalidRelationships = [];

  for (const entity of asArray(model.entities)) {
    if (!nonEmpty(entity.type)) throw new TypeError(`Entity ${entity.id ?? '(unknown)'} requires a type`);
    addNode(nodes, entity, entity.type);
  }
  for (const action of asArray(model.actions)) {
    if (!nonEmpty(action.id)) throw new TypeError('Every action requires a non-empty id');
    if (nodes.has(action.id)) throw new Error(`Duplicate enterprise node id: ${action.id}`);
    const classification = classifyAction(action.id, action);
    nodes.set(action.id, { ...action, ...classification, type: 'action', declaredType: 'action' });
    const consequenceId = `consequence:inferred:${action.id}`;
    if (nodes.has(consequenceId)) throw new Error(`Duplicate enterprise node id: ${consequenceId}`);
    nodes.set(consequenceId, {
      id: consequenceId, type: 'consequence', class: classification.consequence,
      severity: classification.severity, label: classification.label,
      inferred: true, sourceAction: action.id
    });
    edges.push({
      from: action.id, to: consequenceId, kind: 'causes',
      provenance: 'pctr-action-classifier', evidenceStatus: 'inferred'
    });
  }
  for (const consequence of asArray(model.consequences)) {
    addNode(nodes, consequence, consequence.type ?? 'consequence');
  }
  for (const control of asArray(model.controls)) addNode(nodes, control, 'control');

  for (const relation of asArray(model.relationships)) {
    if (!nonEmpty(relation.from) || !nonEmpty(relation.to) || !nonEmpty(relation.kind)) {
      invalidRelationships.push({ relation, reason: 'RELATIONSHIP_REQUIRES_FROM_TO_KIND' });
      continue;
    }
    if (!nodes.has(relation.from) || !nodes.has(relation.to)) {
      invalidRelationships.push({
        relation,
        reason: 'UNRESOLVED_ENDPOINT',
        missing: [relation.from, relation.to].filter((id) => !nodes.has(id))
      });
      continue;
    }
    edges.push({
      from: relation.from, to: relation.to, kind: relation.kind,
      evidenceId: relation.evidenceId ?? null,
      confidence: Number.isFinite(relation.confidence) ? relation.confidence : null,
      evidenceStatus: relation.evidenceStatus ?? 'declared'
    });
  }

  return {
    nodes, edges, invalidRelationships,
    evidence: asArray(model.evidence),
    scope: {
      expectedDomains: asArray(model.scope?.expectedDomains),
      declaredComplete: model.scope?.declaredComplete === true,
      sourceSystems: asArray(model.scope?.sourceSystems),
      lastObservedAt: model.scope?.lastObservedAt ?? null
    }
  };
}

function causalPaths(graph, startId, { maxDepth = 12, maxPaths = 500 } = {}) {
  const evidenceById = evidenceIndex(graph);
  const edgeEvidenceStatus = (edge) => {
    const evidence = edge.evidenceId ? evidenceById.get(edge.evidenceId) : null;
    if (edge.evidenceStatus === 'verified' && evidence?.status === 'verified') return 'verified';
    if (evidence?.status === 'tested' || evidence?.status === 'observed' ||
        edge.evidenceStatus === 'tested' || edge.evidenceStatus === 'observed') return 'partially_supported';
    return 'declared_or_inferred';
  };
  const adjacency = new Map();
  for (const edge of graph.edges) {
    if (!CAUSAL_EDGE_KINDS.has(edge.kind) || edge.provenance === 'pctr-action-classifier') continue;
    const list = adjacency.get(edge.from) ?? [];
    list.push(edge);
    adjacency.set(edge.from, list);
  }
  const paths = [];
  const truncated = { value: false };
  const walk = (nodeId, nodePath, edgePath, seen) => {
    if (paths.length >= maxPaths) { truncated.value = true; return; }
    const node = graph.nodes.get(nodeId);
    if (node && CONSEQUENCE_NODE_TYPES.has(node.type) && nodeId !== startId) {
      paths.push({
        nodes: nodePath,
        edges: edgePath,
        consequence: node,
        evidenceStatus: edgePath.every((e) => edgeEvidenceStatus(e) === 'verified') ? 'verified'
          : edgePath.some((e) => edgeEvidenceStatus(e) === 'partially_supported') ? 'partially_supported'
          : 'declared_or_inferred'
      });
      return;
    }
    if (edgePath.length >= maxDepth) { truncated.value = true; return; }
    for (const edge of adjacency.get(nodeId) ?? []) {
      if (seen.has(edge.to)) continue;
      walk(edge.to, [...nodePath, edge.to], [...edgePath, edge], new Set(seen).add(edge.to));
    }
  };
  walk(startId, [startId], [], new Set([startId]));
  return { paths, truncated: truncated.value };
}

function domainCoverage(graph) {
  const present = new Set([...graph.nodes.values()].map((n) => n.domain).filter(nonEmpty));
  return graph.scope.expectedDomains.map((domain) => ({
    domain, represented: present.has(domain)
  }));
}

function evidenceIndex(graph) {
  return new Map(graph.evidence.filter((e) => nonEmpty(e.id)).map((e) => [e.id, e]));
}

function controlCoverage(graph, consequenceId, evidenceById) {
  const mitigating = graph.edges.filter((e) =>
    e.to === consequenceId && CONTROL_EDGE_KINDS.has(e.kind) ||
    e.from === consequenceId && CONTROL_EDGE_KINDS.has(e.kind)
  );
  return mitigating.map((edge) => {
    const controlId = edge.from === consequenceId ? edge.to : edge.from;
    const control = graph.nodes.get(controlId);
    const evidence = edge.evidenceId ? evidenceById.get(edge.evidenceId) : null;
    return {
      controlId, status: control?.status ?? 'declared',
      evidenceStatus: evidence?.status ?? edge.evidenceStatus ?? 'declared',
      verified: control?.status === 'verified' && evidence?.status === 'verified'
    };
  });
}

export function analyzeEnterpriseConsequenceClosure(modelOrGraph, options = {}) {
  const graph = modelOrGraph?.nodes instanceof Map && Array.isArray(modelOrGraph?.edges)
    ? modelOrGraph : buildEnterpriseConsequenceGraph(modelOrGraph);
  const maxDepth = Number.isInteger(options.maxDepth) ? Math.max(1, options.maxDepth) : 12;
  const maxPaths = Number.isInteger(options.maxPaths) ? Math.max(1, options.maxPaths) : 500;
  const evidenceById = evidenceIndex(graph);
  const actions = [...graph.nodes.values()].filter((n) => n.type === 'action');
  const pathResults = [];
  const actionWithoutPath = [];
  let traversalTruncated = false;

  for (const action of actions) {
    const result = causalPaths(graph, action.id, { maxDepth, maxPaths });
    traversalTruncated ||= result.truncated;
    if (!result.paths.length) actionWithoutPath.push(action.id);
    for (const path of result.paths) {
      pathResults.push({
        actionId: action.id,
        consequenceId: path.consequence.id,
        consequenceClass: path.consequence.class ?? path.consequence.consequence ?? null,
        severity: path.consequence.severity ?? action.severity ?? 'UNKNOWN',
        path: path.nodes,
        edgeKinds: path.edges.map((e) => e.kind),
        evidenceStatus: path.evidenceStatus,
        controls: controlCoverage(graph, path.consequence.id, evidenceById)
      });
    }
  }

  const consequenceNodes = [...graph.nodes.values()].filter((n) => CONSEQUENCE_NODE_TYPES.has(n.type));
  const uncoveredConsequences = consequenceNodes.filter((n) =>
    !n.inferred && !pathResults.some((p) => p.consequenceId === n.id)
  ).map((n) => n.id);
  const missingDomains = domainCoverage(graph).filter((d) => !d.represented).map((d) => d.domain);
  const unresolvedCount = graph.invalidRelationships.length;
  const unverifiedPaths = pathResults.filter((p) => p.evidenceStatus !== 'verified').length;
  const unreconciledInferences = actions.flatMap((action) => {
    if (!action.consequence || action.consequence === 'NONE') return [];
    const explicitPaths = pathResults.filter((path) => path.actionId === action.id);
    const reconciled = explicitPaths.some((path) =>
      path.consequenceClass === action.consequence &&
      severityRank(path.severity) >= severityRank(action.severity)
    );
    return reconciled ? [] : [{ actionId: action.id, inferredConsequence: action.consequence,
      inferredSeverity: action.severity, explicitConsequences: explicitPaths.map((path) => ({
        consequenceClass: path.consequenceClass, severity: path.severity
      })) }];
  });
  const unmitigatedPaths = pathResults.filter((p) => !p.controls.some((c) => c.verified)).length;

  const gaps = [];
  if (!graph.scope.sourceSystems.length) gaps.push({ code: 'NO_SOURCE_SYSTEMS_DECLARED', severity: 'HIGH' });
  if (!graph.scope.declaredComplete) gaps.push({ code: 'SCOPE_NOT_DECLARED_COMPLETE', severity: 'HIGH' });
  if (missingDomains.length) gaps.push({ code: 'EXPECTED_DOMAINS_MISSING', severity: 'HIGH', domains: missingDomains });
  if (unresolvedCount) gaps.push({ code: 'UNRESOLVED_RELATIONSHIPS', severity: 'HIGH', count: unresolvedCount });
  if (actionWithoutPath.length) gaps.push({ code: 'ACTIONS_WITHOUT_CAUSAL_PATH', severity: 'MEDIUM', actions: actionWithoutPath });
  if (uncoveredConsequences.length) gaps.push({ code: 'UNREACHED_CONSEQUENCE_NODES', severity: 'MEDIUM', consequences: uncoveredConsequences });
  if (unverifiedPaths) gaps.push({ code: 'CAUSAL_PATHS_NOT_VERIFIED', severity: 'HIGH', count: unverifiedPaths });
  if (unreconciledInferences.length) gaps.push({ code: 'INFERRED_CONSEQUENCES_NOT_RECONCILED', severity: 'HIGH', actions: unreconciledInferences });
  if (unmitigatedPaths) gaps.push({ code: 'PATHS_WITHOUT_VERIFIED_CONTROL', severity: 'HIGH', count: unmitigatedPaths });
  if (traversalTruncated) gaps.push({ code: 'TRAVERSAL_LIMIT_REACHED', severity: 'HIGH' });

  const status = gaps.length === 0 ? 'EVIDENCE_BOUNDED_CLOSED' : 'OPEN';
  return {
    status,
    counts: {
      entities: [...graph.nodes.values()].filter((n) => !['action', 'control', 'consequence', 'outcome'].includes(n.type)).length,
      actions: actions.length,
      consequenceNodes: consequenceNodes.length,
      causalPaths: pathResults.length,
      verifiedPaths: pathResults.length - unverifiedPaths,
      pathsWithVerifiedControls: pathResults.length - unmitigatedPaths
    },
    coverage: {
      declaredComplete: graph.scope.declaredComplete,
      sourceSystems: graph.scope.sourceSystems,
      domains: domainCoverage(graph),
      unresolvedRelationships: unresolvedCount
    },
    paths: pathResults,
    inferenceReconciliation: { status: unreconciledInferences.length ? 'OPEN' : 'RECONCILED', gaps: unreconciledInferences },
    gaps,
    limitations: [
      'A closed result means the declared and evidenced model passed these checks; it is not proof that the real enterprise has no unknown assets or consequences.',
      'Only allow-listed causal relationship kinds are traversed. Dependency, ownership and connectivity alone do not prove causation.',
      'Action-name classification is an inferred baseline. Enterprise-specific causal claims require explicit relationships and supporting evidence.',
      'This analysis is static over the supplied model; live discovery, temporal simulation and vendor enforcement require separate integrations.'
    ]
  };
}
