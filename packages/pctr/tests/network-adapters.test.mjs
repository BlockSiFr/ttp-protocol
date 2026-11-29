import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCiscoAclExport,
  normalizePaloAltoSecurityExport,
  analyzeEnterpriseConsequenceClosure
} from '../src/index.mjs';

test('normalizes Cisco ACL permit and deny entries as observed evidence, never verified policy', () => {
  const model = normalizeCiscoAclExport({
    hostname: 'edge-fw-01',
    acls: [{ name: 'OUTSIDE-IN', entries: [
      { line: 10, action: 'permit', protocol: 'tcp', source: 'any', destination: '10.0.4.12', service: '443' },
      { line: 20, action: 'deny', protocol: 'ip', source: 'any', destination: 'any' }
    ] }]
  }, { sourceId: 'cisco-api:edge-fw-01', capturedAt: '2026-11-29T12:00:00Z' });

  assert.equal(model.metadata.vendor, 'cisco');
  assert.equal(model.actions.length, 1);
  assert.equal(model.actions[0].consequence, 'ACCESS_GRANTED');
  assert.equal(model.actions[0].severity, 'CRITICAL');
  assert.equal(model.evidence[0].status, 'observed');
  assert.ok(model.relationships.every((r) => r.evidenceStatus === 'observed'));
  assert.equal(model.controls.length, 1);
  assert.equal(analyzeEnterpriseConsequenceClosure(model).status, 'OPEN');
});

test('normalizes Palo Alto security rules including zone and application context', () => {
  const model = normalizePaloAltoSecurityExport({
    device: 'pa-5220',
    rules: [
      { name: 'allow-app-to-db', action: 'allow', source: ['app-subnet'], destination: ['db-subnet'], from: ['trust'], to: ['db'], application: ['postgres'], service: ['tcp-5432'] },
      { name: 'deny-untrusted', action: 'deny', source: ['any'], destination: ['any'], from: ['untrust'], to: ['trust'], disabled: false }
    ]
  });

  assert.equal(model.metadata.vendor, 'paloalto');
  assert.equal(model.actions.length, 1);
  assert.deepEqual(model.actions[0].zones, { from: ['trust'], to: ['db'] });
  assert.deepEqual(model.actions[0].application, ['postgres']);
  assert.equal(model.controls.length, 1);
  assert.equal(model.scope.declaredComplete, false);
});

test('does not create an action for disabled allow rules or silently infer completeness', () => {
  const model = normalizePaloAltoSecurityExport({
    rules: [{ name: 'disabled-allow', action: 'allow', source: 'any', destination: 'any', disabled: true }]
  });
  assert.equal(model.actions.length, 0);
  assert.equal(model.scope.declaredComplete, false);
  assert.equal(model.evidence[0].status, 'observed');
});

test('rejects non-object vendor snapshots', () => {
  assert.throws(() => normalizeCiscoAclExport(null), /must be an object/);
  assert.throws(() => normalizePaloAltoSecurityExport('raw xml'), /must be an object/);
});


test('network grant actions reconcile with the existing PCTR consequence classifier', () => {
  const model = normalizeCiscoAclExport({
    device: 'edge-fw-02',
    acls: [{ name: 'APP-TO-DB', entries: [
      { line: 5, action: 'permit', protocol: 'tcp', source: 'app-net', destination: 'db-net', service: '5432' }
    ] }]
  });
  const result = analyzeEnterpriseConsequenceClosure(model);
  assert.equal(result.inferenceReconciliation.status, 'RECONCILED');
  assert.equal(result.paths[0].consequenceClass, 'ACCESS_GRANTED');
  assert.equal(result.paths[0].evidenceStatus, 'partially_supported');
  assert.ok(result.gaps.some((g) => g.code === 'CAUSAL_PATHS_NOT_VERIFIED'));
});

test('keeps identical vendor rule names distinct across different devices', () => {
  const a = normalizeCiscoAclExport({
    device: 'edge-a', acls: [{ name: 'ALLOW-HTTPS', entries: [{ line: 10, action: 'permit', source: 'web', destination: 'app', service: '443' }] }]
  });
  const b = normalizeCiscoAclExport({
    device: 'edge-b', acls: [{ name: 'ALLOW-HTTPS', entries: [{ line: 10, action: 'permit', source: 'web', destination: 'app', service: '443' }] }]
  });
  assert.notEqual(a.actions[0].id, b.actions[0].id);
  assert.notEqual(a.consequences[0].id, b.consequences[0].id);
  assert.notEqual(a.entities[1]?.id, b.entities[1]?.id);
});

test('treats string true as disabled and preserves wildcard arrays for severity', () => {
  const model = normalizePaloAltoSecurityExport({
    device: 'pa-edge',
    rules: [
      { name: 'disabled', action: 'allow', source: 'any', destination: 'any', disabled: 'true' },
      { name: 'wildcard', action: 'allow', source: ['any'], destination: ['db-net'], service: ['tcp-443'] }
    ]
  });
  assert.equal(model.actions.length, 1);
  assert.equal(model.actions[0].severity, 'CRITICAL');
});
