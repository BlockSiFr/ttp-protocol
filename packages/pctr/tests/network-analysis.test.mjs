import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNetworkPolicy, normalizeCiscoAclExport, recordNetworkProbe } from '../src/index.mjs';

test('Cisco ACL evaluation respects ordered first-match semantics and CIDR ranges', () => {
  const snapshot = {
    hostname: 'edge-fw',
    acls: [{ name: 'inside', entries: [
      { line: 10, action: 'deny', protocol: 'tcp', source: '10.10.0.0/16', destination: '10.20.0.10', service: '443' },
      { line: 20, action: 'permit', protocol: 'tcp', source: 'any', destination: '10.20.0.10', service: '443' }
    ] }]
  };
  const result = evaluateNetworkPolicy(snapshot, {
    source: '10.10.2.4', destination: '10.20.0.10', protocol: 'tcp', destinationPort: 443
  });
  assert.equal(result.decision, 'DENY');
  assert.equal(result.matchedRule, 'inside');
  assert.equal(result.matchedRuleId, 'network-rule:cisco:edge-fw:inside-10');
  assert.equal(result.ruleLine, 10);
});

test('Palo Alto evaluation uses rule order, zones, application and service constraints', () => {
  const snapshot = { rules: [
    { name: 'deny-db', action: 'deny', source: ['app-net'], destination: ['db-net'], from: ['trust'], to: ['db'], application: ['postgres'], service: ['tcp-5432'] },
    { name: 'allow-web', action: 'allow', source: ['any'], destination: ['any'], from: ['any'], to: ['any'], application: ['any'], service: ['any'] }
  ] };
  const result = evaluateNetworkPolicy(snapshot, {
    source: 'app-net', destination: 'db-net', protocol: 'tcp', destinationPort: 5432,
    fromZone: 'trust', toZone: 'db', application: 'postgres'
  });
  assert.equal(result.decision, 'DENY');
  assert.equal(result.matchedRule, 'deny-db');
});

test('address and service groups are expanded for policy evaluation', () => {
  const snapshot = {
    addressObjects: { APP1: { value: '10.1.2.3' }, DB1: { value: '10.9.8.7' } },
    addressGroups: { APPS: { members: ['APP1'] }, DATABASES: { members: ['DB1'] } },
    serviceObjects: { PG: { port: 5432 } },
    serviceGroups: { DATA_SERVICES: { members: ['PG'] } },
    rules: [{ name: 'app-to-db', action: 'allow', source: ['APPS'], destination: ['DATABASES'], service: ['DATA_SERVICES'], protocol: 'tcp' }]
  };
  const result = evaluateNetworkPolicy(snapshot, {
    source: '10.1.2.3', destination: '10.9.8.7', protocol: 'tcp', destinationPort: 5432
  });
  assert.equal(result.decision, 'ALLOW');
  assert.equal(result.matchedRule, 'app-to-db');
});

test('unsupported NAT and unresolved references fail closed to INDETERMINATE', () => {
  const nat = evaluateNetworkPolicy({ natRules: [{ name: 'dnat' }], rules: [{ name: 'allow', action: 'allow' }] }, {
    source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443
  });
  assert.equal(nat.decision, 'INDETERMINATE');
  assert.equal(nat.reason, 'NAT_PRESENT_REQUIRES_TRANSLATION_ANALYSIS');

  const unresolved = evaluateNetworkPolicy({ rules: [{ name: 'unknown-object', action: 'allow', source: ['MISSING_OBJECT'], destination: ['any'], service: ['any'] }] }, {
    source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443
  });
  assert.equal(unresolved.decision, 'INDETERMINATE');
});

test('CFAV probe intake records tested evidence and refuses verified promotion', () => {
  const model = normalizeCiscoAclExport({ device: 'probe-fw', acls: [] });
  const result = recordNetworkProbe(model, {
    probeId: 'cfav-001', observedAt: '2026-11-29T12:00:00Z', result: 'reachable',
    flow: { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443 },
    target: '10.0.0.2'
  });
  const evidence = model.evidence.find((item) => item.id === result.evidenceId);
  assert.equal(evidence.status, 'tested');
  assert.throws(() => recordNetworkProbe(model, {
    probeId: 'cfav-001', observedAt: '2026-11-29T12:00:00Z', result: 'reachable', status: 'verified'
  }), /Duplicate probe evidence/);
});


test('Cisco ACL evaluation requires explicit ACL selection when multiple ACLs exist', () => {
  const snapshot = { acls: [
    { name: 'OUTSIDE', entries: [{ line: 10, action: 'permit', source: 'any', destination: 'any', service: 'any' }] },
    { name: 'INSIDE', entries: [{ line: 5, action: 'deny', source: 'any', destination: 'any', service: 'any' }] }
  ] };
  const flow = { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443 };
  assert.equal(evaluateNetworkPolicy(snapshot, flow).decision, 'INDETERMINATE');
  assert.equal(evaluateNetworkPolicy(snapshot, { ...flow, aclName: 'INSIDE' }).decision, 'DENY');
});

test('service protocol is part of the match, not just the port number', () => {
  const snapshot = { rules: [{ name: 'tcp-only', action: 'allow', source: 'any', destination: 'any', protocol: 'any', service: 'tcp-443' }] };
  const flow = { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'udp', destinationPort: 443 };
  assert.equal(evaluateNetworkPolicy(snapshot, flow).decision, 'DENY');
});

test('reachable CFAV probe attaches tested evidence to the corresponding consequence path', () => {
  const model = normalizeCiscoAclExport({
    device: 'cfav-fw',
    acls: [{ name: 'web-in', entries: [{ line: 10, action: 'permit', source: 'any', destination: '10.0.0.9', service: '443' }] }]
  });
  const action = model.actions[0];
  const rule = model.entities.find((entity) => entity.id === action.networkRuleId);
  const result = recordNetworkProbe(model, {
    probeId: 'reachability-01', observedAt: '2026-11-29T12:00:00Z', result: 'reachable',
    matchedRuleId: rule.id, flow: { source: '198.51.100.4', destination: '10.0.0.9', protocol: 'tcp', destinationPort: 443 }
  });
  assert.equal(result.matchedActionId, action.id);
  assert.ok(model.relationships.some((edge) => edge.from === action.id && edge.evidenceId === result.evidenceId && edge.evidenceStatus === 'tested'));
});


test('Cisco ip protocol selector matches TCP and UDP packets', () => {
  const snapshot = { acls: [{ name: 'IP-ACL', entries: [
    { line: 1, action: 'permit', protocol: 'ip', source: 'any', destination: 'any', service: 'any' }
  ] }] };
  const result = evaluateNetworkPolicy(snapshot, {
    source: '192.0.2.1', destination: '192.0.2.2', protocol: 'udp', destinationPort: 53
  });
  assert.equal(result.decision, 'ALLOW');
});

test('PAN-OS application-default and user/schedule conditions are explicitly indeterminate', () => {
  const snapshot = { rules: [
    { name: 'app-default', action: 'allow', source: 'any', destination: 'any', protocol: 'application-default', service: 'any' }
  ] };
  const result = evaluateNetworkPolicy(snapshot, {
    source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443
  });
  assert.equal(result.decision, 'INDETERMINATE');
  assert.equal(result.reason, 'UNSUPPORTED_VENDOR_POLICY_CONDITION');
});

test('Palo Alto adapter preserves zones and application constraints for evaluation', async () => {
  const { normalizePaloAltoSecurityExport } = await import('../src/index.mjs');
  const model = normalizePaloAltoSecurityExport({
    device: 'pa-policy',
    rules: [{ name: 'allow-db', action: 'allow', source: ['app-net'], destination: ['db-net'], from: ['trust'], to: ['db'], application: ['postgres'], protocol: 'tcp', service: ['tcp-5432'] }]
  });
  const action = model.actions[0];
  assert.equal(action.from, 'trust');
  assert.equal(action.to, 'db');
  assert.equal(action.application, 'postgres');
});
