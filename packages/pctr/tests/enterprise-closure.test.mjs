import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnterpriseConsequenceGraph,
  analyzeEnterpriseConsequenceClosure
} from '../src/enterprise-closure.mjs';

const base = {
  scope: { expectedDomains: ['identity', 'data', 'network'], declaredComplete: true, sourceSystems: ['cmdb', 'iam'] },
  entities: [
    { id: 'id:vendor', type: 'identity', domain: 'identity' },
    { id: 'api:edge', type: 'application', domain: 'network' },
    { id: 'db:customers', type: 'data_asset', domain: 'data' },
    { id: 'ctl:deny', type: 'control', status: 'verified' }
  ],
  actions: [{ id: 'customers.delete', domain: 'data' }],
  consequences: [{ id: 'outcome:customer-data-loss', type: 'outcome', class: 'DATA_DELETED', severity: 'CRITICAL' }],
  evidence: [{ id: 'ev:path', status: 'verified' }, { id: 'ev:control', status: 'verified' }],
  relationships: [
    { from: 'id:vendor', to: 'api:edge', kind: 'calls' },
    { from: 'api:edge', to: 'customers.delete', kind: 'can_reach', evidenceId: 'ev:path', evidenceStatus: 'verified' },
    { from: 'customers.delete', to: 'outcome:customer-data-loss', kind: 'causes', evidenceId: 'ev:path', evidenceStatus: 'verified' },
    { from: 'ctl:deny', to: 'outcome:customer-data-loss', kind: 'prevents', evidenceId: 'ev:control', evidenceStatus: 'verified' }
  ]
};

test('builds a typed enterprise graph and retains PCTR action classification', () => {
  const graph = buildEnterpriseConsequenceGraph(base);
  assert.equal(graph.nodes.get('customers.delete').consequence, 'DATA_DELETED');
  assert.equal(graph.nodes.get('api:edge').type, 'application');
  assert.ok(graph.edges.some((e) => e.kind === 'can_reach'));
});

test('finds verified causal paths and verified controls without treating dependency edges as causation', () => {
  const result = analyzeEnterpriseConsequenceClosure(base);
  const path = result.paths.find((p) => p.consequenceId === 'outcome:customer-data-loss');
  assert.ok(path);
  assert.equal(path.evidenceStatus, 'verified');
  assert.equal(path.controls[0].verified, true);
  assert.equal(result.status, 'EVIDENCE_BOUNDED_CLOSED');
});

test('keeps closure open when enterprise scope or evidence is incomplete', () => {
  const model = structuredClone(base);
  model.scope.declaredComplete = false;
  model.scope.sourceSystems = [];
  model.relationships = model.relationships.filter((e) => e.kind !== 'causes');
  const result = analyzeEnterpriseConsequenceClosure(model);
  assert.equal(result.status, 'OPEN');
  assert.ok(result.gaps.some((g) => g.code === 'SCOPE_NOT_DECLARED_COMPLETE'));
  assert.ok(result.gaps.some((g) => g.code === 'NO_SOURCE_SYSTEMS_DECLARED'));
  assert.ok(result.gaps.some((g) => g.code === 'ACTIONS_WITHOUT_CAUSAL_PATH'));
});

test('reports unresolved relationship endpoints rather than silently dropping them', () => {
  const model = structuredClone(base);
  model.relationships.push({ from: 'missing:asset', to: 'customers.delete', kind: 'can_reach' });
  const result = analyzeEnterpriseConsequenceClosure(model);
  assert.equal(result.coverage.unresolvedRelationships, 1);
  assert.ok(result.gaps.some((g) => g.code === 'UNRESOLVED_RELATIONSHIPS'));
});

test('bounds traversal and reports truncation', () => {
  const model = structuredClone(base);
  model.entities.push({ id: 'service:middle', type: 'service', domain: 'operations' });
  model.relationships = model.relationships.filter((e) => e.kind !== 'causes');
  model.relationships.push(
    { from: 'customers.delete', to: 'service:middle', kind: 'modifies', evidenceId: 'ev:path', evidenceStatus: 'verified' },
    { from: 'service:middle', to: 'outcome:customer-data-loss', kind: 'causes', evidenceId: 'ev:path', evidenceStatus: 'verified' }
  );
  const result = analyzeEnterpriseConsequenceClosure(model, { maxDepth: 1 });
  assert.ok(result.gaps.some((g) => g.code === 'TRAVERSAL_LIMIT_REACHED'));
});


test('does not accept a verified edge label without a verified evidence record', () => {
  const model = structuredClone(base);
  model.evidence = model.evidence.filter((e) => e.id !== 'ev:path');
  const result = analyzeEnterpriseConsequenceClosure(model);
  const path = result.paths.find((p) => p.consequenceId === 'outcome:customer-data-loss');
  assert.equal(path.evidenceStatus, 'declared_or_inferred');
  assert.equal(result.status, 'OPEN');
  assert.ok(result.gaps.some((g) => g.code === 'CAUSAL_PATHS_NOT_VERIFIED'));
});

test('keeps closure open when explicit outcomes do not reconcile with PCTR inferred consequences', () => {
  const model = structuredClone(base);
  model.consequences[0].class = 'MESSAGE_SENT';
  const result = analyzeEnterpriseConsequenceClosure(model);
  assert.equal(result.inferenceReconciliation.status, 'OPEN');
  assert.ok(result.gaps.some((g) => g.code === 'INFERRED_CONSEQUENCES_NOT_RECONCILED'));
  assert.equal(result.status, 'OPEN');
});
