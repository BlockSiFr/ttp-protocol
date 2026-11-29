const asArray = (v) => Array.isArray(v) ? v : v == null ? [] : [v];
const norm = (v) => String(v ?? '').trim().toLowerCase();
const any = (v) => ['any', 'all', '*', '0.0.0.0/0', '::/0'].includes(norm(v));
const split = (v) => asArray(v).flatMap((x) => String(x).split(',')).map((x) => x.trim()).filter(Boolean);

function ipv4Number(value) {
  const parts = String(value).split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) { if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null; n = (n * 256 + Number(part)) >>> 0; }
  return n >>> 0;
}
function ipMatches(candidate, address) {
  if (any(address)) return true;
  const [base, bitsText] = String(address).split('/');
  const ip = ipv4Number(candidate), network = ipv4Number(base);
  if (ip === null || network === null) return norm(candidate) === norm(address);
  if (bitsText === undefined) return ip === network;
  const bits = Number(bitsText); if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ip & mask) === (network & mask);
}
function expandAddress(value, snapshot, seen = new Set()) {
  const token = String(value);
  if (any(token) || ipv4Number(token) !== null || token.includes('/')) return [token];
  const objects = snapshot.addressObjects ?? {}, groups = snapshot.addressGroups ?? {};
  if (seen.has(token)) return [];
  if (Object.hasOwn(objects, token)) return split(objects[token].value ?? objects[token].address ?? objects[token]);
  if (Object.hasOwn(groups, token)) { const next = new Set(seen).add(token); return split(groups[token].members ?? groups[token]).flatMap((x) => expandAddress(x, snapshot, next)); }
  return [token];
}
function addressFieldMatches(candidate, configured, snapshot) {
  const entries = split(configured); if (!entries.length) return { match: false, unresolved: true };
  let unresolved = false;
  for (const entry of entries) {
    const expanded = expandAddress(entry, snapshot); if (!expanded.length) unresolved = true;
    for (const address of expanded) {
      if (ipMatches(candidate, address)) return { match: true, unresolved: false };
      if (ipv4Number(candidate) === null && !any(address) && norm(candidate) === norm(address)) return { match: true, unresolved: false };
    }
    if (expanded.some((x) => ipv4Number(x) === null && !any(x))) unresolved = true;
  }
  return { match: false, unresolved };
}
function portMatches(candidate, configured, snapshot, protocol) {
  const port = Number(candidate); if (!Number.isInteger(port) || port < 0 || port > 65535) return { match: false, unresolved: true };
  const entries = split(configured); if (!entries.length || entries.some(any)) return { match: true, unresolved: false };
  const groups = snapshot.serviceGroups ?? {}, objects = snapshot.serviceObjects ?? {}, expanded = [];
  const visit = (name, seen = new Set()) => {
    if (seen.has(name)) return;
    if (Object.hasOwn(objects, name)) { const value = objects[name].port ?? objects[name].destinationPort ?? objects[name].value; if (value !== undefined) expanded.push(String(value)); }
    else if (Object.hasOwn(groups, name)) { const next = new Set(seen).add(name); split(groups[name].members ?? groups[name]).forEach((x) => visit(x, next)); }
    else expanded.push(name);
  };
  entries.forEach((x) => visit(x)); let unresolved = false;
  for (const entry of expanded) {
    const match = entry.match(/^(tcp|udp)[-/:](\d+)(?:-(\d+))?$/i) ?? entry.match(/^(\d+)(?:-(\d+))?$/);
    if (!match) { unresolved = true; continue; }
    const serviceProtocol = match.length === 4 ? norm(match[1]) : null;
    const low = Number(match.length === 4 ? match[2] : match[1]), high = Number(match.length === 4 ? (match[3] ?? match[2]) : (match[2] ?? match[1]));
    if ((!serviceProtocol || serviceProtocol === norm(protocol)) && port >= low && port <= high) return { match: true, unresolved: false };
  }
  return { match: false, unresolved };
}
function valuesMatch(candidate, configured) { const entries = split(configured); return !entries.length || entries.some((x) => any(x) || norm(x) === norm(candidate)); }
function protocolMatches(candidate, configured) { const entries = split(configured); return !entries.length || entries.some((x) => any(x) || norm(x) === 'ip' || norm(x) === norm(candidate)); }
function collectRules(snapshot) {
  if (Array.isArray(snapshot.rules)) return snapshot.rules.map((rule, index) => ({ ...rule, __id: rule.uuid ?? rule.name ?? ('rule-' + (index + 1)), __index: index, __source: 'paloalto' }));
  const rules = [];
  for (const acl of asArray(snapshot.acls)) {
    const entries = asArray(acl.entries).map((entry, index) => ({
      ...entry, name: entry.name ?? acl.name, __id: entry.id ?? ((acl.name ?? 'acl') + '-' + (entry.line ?? index + 1)), __aclName: acl.name,
      __index: index, __line: Number(entry.line ?? index + 1), __source: 'cisco'
    })).sort((a, b) => a.__line - b.__line);
    rules.push(...entries);
  }
  return rules;
}
/** Static ordered policy evaluation. INDETERMINATE is returned for unsupported constructs. */
export function evaluateNetworkPolicy(snapshot, flow) {
  if (!snapshot || typeof snapshot !== 'object' || !flow || typeof flow !== 'object') throw new TypeError('snapshot and flow must be objects');
  if (!flow.source || !flow.destination || !flow.protocol || flow.destinationPort === undefined) return { decision: 'INDETERMINATE', reason: 'FLOW_REQUIRES_SOURCE_DESTINATION_PROTOCOL_AND_DESTINATION_PORT', matchedRule: null };
  if (Array.isArray(snapshot.acls) && snapshot.acls.length > 1 && !flow.aclName) return { decision: 'INDETERMINATE', reason: 'MULTIPLE_ACLS_REQUIRE_INTERFACE_DIRECTION_BINDING', matchedRule: null };
  const rules = collectRules(snapshot).filter((rule) => !rule.__aclName || !flow.aclName || rule.__aclName === flow.aclName);
  if (!rules.length) return { decision: 'INDETERMINATE', reason: 'NO_RULES_IN_SNAPSHOT', matchedRule: null };
  if (asArray(snapshot.natRules).length || asArray(snapshot.nat).length) return { decision: 'INDETERMINATE', reason: 'NAT_PRESENT_REQUIRES_TRANSLATION_ANALYSIS', matchedRule: null };
  for (const rule of rules) {
    if (rule.disabled === true || rule.disabled === 'true' || rule.disabled === 'yes') continue;
    const action = norm(rule.action);
    if (norm(rule.protocol) === 'application-default' || rule.sourceUser || rule.schedule || rule.negateSource || rule.negateDestination) return { decision: 'INDETERMINATE', reason: 'UNSUPPORTED_VENDOR_POLICY_CONDITION', matchedRule: rule.name ?? null };
    if (!['allow', 'permit', 'accept', 'deny', 'drop', 'reject'].includes(action)) return { decision: 'INDETERMINATE', reason: 'UNSUPPORTED_RULE_ACTION', matchedRule: rule.name ?? null };
    const src = addressFieldMatches(flow.source, rule.source ?? 'any', snapshot);
    const dst = addressFieldMatches(flow.destination, rule.destination ?? 'any', snapshot);
    const service = portMatches(flow.destinationPort, rule.service ?? 'any', snapshot, flow.protocol);
    const protocol = protocolMatches(flow.protocol, rule.protocol ?? 'any');
    const app = valuesMatch(flow.application ?? '', rule.application ?? 'any');
    const from = valuesMatch(flow.fromZone ?? '', rule.from ?? 'any');
    const to = valuesMatch(flow.toZone ?? '', rule.to ?? 'any');
    if ([src, dst, service].some((x) => x.unresolved)) return { decision: 'INDETERMINATE', reason: 'UNRESOLVED_ADDRESS_OR_SERVICE_REFERENCE', matchedRule: rule.name ?? null };
    if (!(src.match && dst.match && service.match && protocol && app && from && to)) continue;
    return { decision: ['allow', 'permit', 'accept'].includes(action) ? 'ALLOW' : 'DENY', reason: 'FIRST_MATCHING_RULE', matchedRule: rule.name ?? rule.id ?? ('rule-' + (rule.__index + 1)), ruleIndex: rule.__index, ruleLine: rule.__line ?? null, policySource: rule.__source, matchedRuleId: 'network-rule:' + rule.__source + ':' + String(snapshot.device ?? snapshot.hostname ?? (rule.__source === 'cisco' ? 'cisco-device' : 'paloalto-device')).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + ':' + String(rule.__id).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), flow: { ...flow }, limitations: ['Static evaluation of the supplied normalized policy snapshot only.', 'Does not prove route availability, live session establishment, endpoint state, or application-layer success.', 'Does not resolve NAT, dynamic objects, identity/user matching, schedules, threat profiles, or vendor-specific implicit behavior.'] };
  }
  return { decision: 'DENY', reason: snapshot.defaultAction ? 'EXPLICIT_DEFAULT_ACTION' : 'IMPLICIT_DEFAULT_DENY', matchedRule: null, flow: { ...flow }, limitations: ['Static policy evaluation only; live reachability requires CFAV probing.'] };
}
/** Records an externally observed probe. This helper cannot promote evidence to verified. */
export function recordNetworkProbe(model, probe) {
  if (!model || typeof model !== 'object' || !Array.isArray(model.evidence)) throw new TypeError('model must be a normalized PCTR model with evidence');
  if (!probe || typeof probe !== 'object' || !probe.probeId || !probe.observedAt || !['reachable', 'unreachable', 'blocked', 'error'].includes(probe.result)) throw new TypeError('probe requires probeId, observedAt and a supported result');
  const evidenceId = 'evidence:network-probe:' + String(probe.probeId).replace(/[^a-zA-Z0-9._-]/g, '-');
  if (model.evidence.some((item) => item.id === evidenceId)) throw new Error('Duplicate probe evidence: ' + evidenceId);
  model.evidence.push({ id: evidenceId, status: 'tested', source: probe.source ?? 'cfav-network-probe', sourceType: 'network_probe', capturedAt: probe.observedAt, statement: 'Probe ' + probe.probeId + ' observed result: ' + probe.result + '.', probeId: probe.probeId, flow: probe.flow ?? null, target: probe.target ?? null, result: probe.result, rawEvidenceDigest: probe.rawEvidenceDigest ?? null });
  const matchedAction = probe.matchedRuleId ? asArray(model.actions).find((action) => action.networkRuleId === probe.matchedRuleId) : null;
  if (matchedAction && probe.result === 'reachable') {
    const existing = asArray(model.relationships).find((edge) => edge.from === matchedAction.id && edge.kind === 'causes');
    if (existing) model.relationships.push({ from: existing.from, to: existing.to, kind: existing.kind, evidenceId, evidenceStatus: 'tested' });
  }
  model.metadata = { ...(model.metadata ?? {}), probes: [...asArray(model.metadata?.probes), { probeId: probe.probeId, evidenceId, result: probe.result, matchedRuleId: probe.matchedRuleId ?? null }] };
  return { model, evidenceId, evidenceStatus: 'tested', matchedActionId: matchedAction?.id ?? null };
}