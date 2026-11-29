import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNetworkPath } from '../src/network-path-analysis.mjs';

const allow = { rules: [{ name: 'allow', action: 'allow', source: 'any', destination: 'any', protocol: 'ip', destinationPort: 'any' }] };
const deny = { rules: [{ name: 'deny', action: 'deny', source: 'any', destination: 'any', protocol: 'ip', destinationPort: 'any' }] };

test('composes static allow across explicitly declared boundaries', () => {
  const result = analyzeNetworkPath([{ id: 'edge', snapshot: allow }, { id: 'core', snapshot: allow }], { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443 });
  assert.equal(result.decision, 'ALLOW');
  assert.equal(result.evaluatedBoundaryCount, 2);
  assert.equal(result.status, 'ALL_DECLARED_BOUNDARIES_STATICALLY_ALLOW');
});

test('stops composition at a deny boundary', () => {
  const result = analyzeNetworkPath([{ id: 'edge', snapshot: allow }, { id: 'core', snapshot: deny }, { id: 'last', snapshot: allow }], { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443 });
  assert.equal(result.decision, 'DENY');
  assert.equal(result.evaluatedBoundaryCount, 2);
});

test('preserves indeterminate and stops instead of treating it as allow', () => {
  const result = analyzeNetworkPath([{ id: 'edge', snapshot: { rules: [{ name: 'conditional', action: 'allow', application: 'application-default', source: 'any', destination: 'any', protocol: 'tcp', destinationPort: 'any' }] } }, { id: 'core', snapshot: allow }], { source: '10.0.0.1', destination: '10.0.0.2', protocol: 'tcp', destinationPort: 443 });
  assert.equal(result.decision, 'INDETERMINATE');
  assert.equal(result.evaluatedBoundaryCount, 1);
});

test('validates path and duplicate boundary IDs', () => {
  assert.throws(() => analyzeNetworkPath([], {}), /non-empty array/);
  assert.throws(() => analyzeNetworkPath([{ id: 'same', snapshot: allow }, { id: 'same', snapshot: allow }], { source: 'a', destination: 'b', protocol: 'tcp', destinationPort: 1 }), /Duplicate path boundary id/);
});
