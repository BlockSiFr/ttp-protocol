import { createHash } from 'node:crypto';

// Read-only adapters for normalized Cisco ASA/IOS-style ACL exports and Palo Alto
// security-rule exports. These functions do not connect to devices or mutate policy.
// They intentionally mark snapshots OBSERVED, never VERIFIED.

const arr = (v) => Array.isArray(v) ? v : [];
const str = (v, fallback = '') => typeof v === 'string' && v.trim() ? v.trim() : fallback;
const valueText = (v, fallback = 'unknown') => Array.isArray(v) ? (v.length ? v.map(String).join(',') : fallback) : str(v, fallback);
const slug = (v) => String(v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unnamed';
const stable = (v) => {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]));
  return v;
};
const digest = (v) => createHash('sha256').update(JSON.stringify(stable(v))).digest('hex');

function baseModel(vendor, device, sourceId, snapshot, capturedAt) {
  const deviceId = `network-device:${slug(device)}`;
  const evidenceId = `evidence:${vendor}:${digest(snapshot).slice(0, 24)}`;
  return {
    scope: {
      expectedDomains: ['network', 'identity', 'application', 'data'],
      declaredComplete: false,
      sourceSystems: [str(sourceId, `${vendor}-configuration-export`)],
      lastObservedAt: capturedAt
    },
    entities: [{
      id: deviceId, type: 'network_boundary', domain: 'network',
      vendor, label: device, source: sourceId
    }],
    actions: [],
    consequences: [],
    controls: [],
    relationships: [],
    evidence: [{
      id: evidenceId, status: 'observed', source: sourceId,
      sourceType: vendor, capturedAt, sha256: digest(snapshot),
      statement: 'Configuration snapshot observed; policy effectiveness and traffic behavior are not verified.'
    }],
    metadata: { vendor, device, sourceId, capturedAt, evidenceId, readOnly: true }
  };
}

function addRule(model, { id, name, action, source, destination, protocol, service, zones, from, to, application, disabled, line }) {
  const ruleId = `network-rule:${model.metadata.vendor}:${slug(model.metadata.device)}:${slug(id || name)}`;
  const actionId = `network.acl.grant.${model.metadata.vendor}.${slug(model.metadata.device)}.${slug(id || name)}`;
  const evidenceId = model.metadata.evidenceId;
  const normalizedAction = String(action).toLowerCase();
  const isAllow = ['allow', 'permit', 'accept'].includes(normalizedAction);
  const isDeny = ['deny', 'drop', 'reject'].includes(normalizedAction);
  const isActive = disabled !== true && disabled !== 'yes' && disabled !== 'true';

  model.entities.push({
    id: ruleId, type: 'network_policy_rule', domain: 'network',
    label: str(name, id), vendor: model.metadata.vendor,
    action: normalizedAction, source, destination, protocol, service,
    zones, from, to, application, disabled: !isActive, sourceLine: line ?? null
  });

  if (isAllow && isActive) {
    const outcomeId = `outcome:network-access:${model.metadata.vendor}:${slug(model.metadata.device)}:${slug(id || name)}`;
    model.actions.push({
      id: actionId, domain: 'network', source: model.metadata.sourceId,
      consequence: 'ACCESS_GRANTED',
      severity: source === 'any' || destination === 'any' || service === 'any' ? 'CRITICAL' : 'HIGH',
      networkRuleId: ruleId, source, destination, protocol, service, zones, from, to, application
    });
    model.consequences.push({
      id: outcomeId, type: 'outcome', class: 'ACCESS_GRANTED',
      severity: source === 'any' || destination === 'any' || service === 'any' ? 'CRITICAL' : 'HIGH',
      domain: 'network',
      description: `Rule ${str(name, id)} permits network reachability from ${source} to ${destination}.`
    });
    model.relationships.push(
      { from: actionId, to: ruleId, kind: 'executes_on', evidenceId, evidenceStatus: 'observed' },
      { from: ruleId, to: outcomeId, kind: 'causes', evidenceId, evidenceStatus: 'observed' },
      { from: actionId, to: model.metadata.device ? `network-device:${slug(model.metadata.device)}` : '', kind: 'executes_on', evidenceId, evidenceStatus: 'observed' },
      { from: actionId, to: outcomeId, kind: 'causes', evidenceId, evidenceStatus: 'observed' }
    );
  } else if (isDeny && isActive) {
    model.controls.push({
      id: `control:${slug(ruleId)}`, status: 'declared', domain: 'network',
      label: `Deny rule: ${str(name, id)}`, sourceRuleId: ruleId
    });
  }
}

function finalize(model) {
  model.relationships = model.relationships.filter((r) => r.from && r.to);
  return model;
}

/**
 * Cisco input contract:
 * { device, acls: [{ name, entries: [{ id?, line?, action, protocol?, source,
 *   destination, service?, disabled? }] }] }
 * This accepts normalized export data, not arbitrary running-config text.
 */
export function normalizeCiscoAclExport(snapshot, { sourceId = 'cisco-config-export', capturedAt = new Date().toISOString() } = {}) {
  if (!snapshot || typeof snapshot !== 'object') throw new TypeError('Cisco snapshot must be an object');
  const device = str(snapshot.device ?? snapshot.hostname, 'cisco-device');
  const model = baseModel('cisco', device, sourceId, snapshot, capturedAt);
  for (const acl of arr(snapshot.acls)) {
    for (const [index, entry] of arr(acl.entries).entries()) {
      if (!entry || !['permit', 'deny', 'allow', 'drop', 'reject', 'accept'].includes(String(entry.action).toLowerCase())) continue;
      addRule(model, {
        id: entry.id ?? `${acl.name ?? 'acl'}-${entry.line ?? index + 1}`,
        name: entry.name ?? acl.name,
        action: entry.action,
        source: valueText(entry.source),
        destination: valueText(entry.destination),
        protocol: valueText(entry.protocol, 'ip'),
        service: valueText(entry.service, 'any'),
        line: entry.line,
        disabled: entry.disabled
      });
    }
  }
  return finalize(model);
}

/**
 * Palo Alto input contract:
 * { device, rules: [{ name, action: allow|deny, source, destination,
 *   from, to, application, service, disabled }] }
 * This accepts normalized PAN-OS API/export data, not raw XML.
 */
export function normalizePaloAltoSecurityExport(snapshot, { sourceId = 'paloalto-config-export', capturedAt = new Date().toISOString() } = {}) {
  if (!snapshot || typeof snapshot !== 'object') throw new TypeError('Palo Alto snapshot must be an object');
  const device = str(snapshot.device ?? snapshot.hostname, 'paloalto-device');
  const model = baseModel('paloalto', device, sourceId, snapshot, capturedAt);
  for (const [index, rule] of arr(snapshot.rules).entries()) {
    if (!rule || !['allow', 'deny', 'drop', 'reject', 'accept', 'permit'].includes(String(rule.action).toLowerCase())) continue;
    addRule(model, {
      id: rule.uuid ?? rule.name ?? `rule-${index + 1}`,
      name: rule.name,
      action: rule.action,
      source: valueText(rule.source),
      destination: valueText(rule.destination),
      protocol: valueText(rule.protocol, 'application-default'),
      service: valueText(rule.service, 'any'),
      from: valueText(rule.from, 'any'),
      to: valueText(rule.to, 'any'),
      zones: { from: arr(rule.from), to: arr(rule.to) },
      application: valueText(rule.application, 'any'),
      disabled: rule.disabled === true || rule.disabled === 'yes' || rule.disabled === 'true'
    });
  }
  return finalize(model);
}
