# Proof and routing: independent review profile

Status: proposed specification profile, 2026-12-31. Not a ratified standard, production certification, or claim of implementation conformance. Existing wire formats and normative protocol documents remain authoritative until a versioned change is accepted.

## Scope and proof boundaries

TTP establishes chain trust; PCTR selects admissible routes; RAP evaluates execution authority; the effect boundary enforces it. A trust proof is not an execution grant. A signed receipt is not independent evidence of an external effect. A consequence preview is conditional on the completeness and accuracy of its graph, parameters and observations.

## Proposed formal model

Let G=(V,E) be a directed graph of actors and evidenced handoffs, q an exact action request, t the evaluation time, and P the applicable policy snapshot. Let C(q) be the modeled consequence. For each candidate route r, define admissibility A(r,q,t,P) as the conjunction of:

- trusted root and continuous, verified links;
- valid issuer, subject, scope, freshness, expiration and revocation checks;
- no amplification of delegated authority or trust along a chain;
- evidence-derived trust meeting the consequence-specific threshold;
- applicable jurisdiction, resource, parameter and other route constraints.

Unknown required predicates do not pass. Required human approval is an execution gate, not evidence that a route is already authorized. Route selection may identify a candidate pending approval but MUST NOT confer execution authority.

Select a route only from the admissible set. Cost, latency and historical performance may rank that set but cannot override admissibility. If the set is empty, return a structured failure; do not silently relax policy. Route discovery completeness is a separate property and must not be inferred from selection correctness. Tie-breaking and numeric precision require a versioned interoperability profile.

## Proposed proof obligations

1. **Sound selection:** every selected admissible route satisfies A under the recorded inputs.
2. **Non-amplification:** effective delegated scope is contained in upstream scope; downstream trust cannot exceed its governing chain bound.
3. **Parameter binding:** a material change to action, target, parameters, policy or consequence invalidates the corresponding authority.
4. **Freshness:** expired, revoked or stale required evidence cannot establish admissibility.
5. **Replay resistance:** an execution grant cannot be spent twice within its declared replay domain; distributed deployments require atomic consumption.
6. **Boundary enforcement:** a protected effect may occur only after independent authority verification and required approvals, assuming every relevant effect path is mediated.
7. **Receipt integrity:** verification checks signatures against independently trusted keys and chain linkage. Completeness requires an independently retained checkpoint or equivalent external evidence; a valid prefix alone cannot prove no records were omitted.

These are obligations, not proved theorems about all deployments. Each depends on explicit assumptions including trusted roots, correct clocks, canonical encoding, complete mediation and reliable policy inputs.

## Interoperability review

Use the existing protocol scoring and aggregation specifications, signed authority and receipt formats, and Go/JS conformance fixtures. Do not invent a competing wire format. A review should identify the exact version and commit, canonical byte representation, numeric rounding, clock tolerance, issuer enrollment and revocation semantics, route bounds and cycle handling, failure codes and replay domain. Where these are unspecified, record an open issue rather than guessing.

## Independent challenge matrix

| Challenge | Expected result |
| --- | --- |
| Faster route has stale required evidence | Reject route regardless of cost |
| Missing evidence or untrusted root | No admissible protected route |
| Delegation expands upstream scope | Reject expanded authority |
| Same grant, altered amount or target | Reject execution |
| Valid route, missing mandatory approval | No protected effect |
| Concurrent reuse of a single-use grant | At most one accepted consumption within replay domain |
| Receipt signed by attacker-controlled embedded key | No trusted signer verification |
| Valid receipt but no target-side observation | Effect remains independently unverified |
| Receipt suffix removed | Local chain may remain valid; external checkpoint needed |
| Incomplete consequence inventory | Report coverage limitation; no universal safety claim |

These are proposed review cases, not a new test run. See [existing acceptance evidence](CFAV_SECURITY_ACCEPTANCE_2026-11-02.md) for bounded regression coverage and deployment prerequisites.

## Open specification questions

- The top-level specification describes signed-claim as future while the acceptance matrix describes signed attestation and authority implementations. Distinguish object types, profiles and implementation status before changing normative language.
- The MVP linear decay description specifies the half-life point but not an unambiguous function for all times. Reconcile with the evaluator and scoring specifications; publish boundary vectors.
- The delegation section allows a policy exception to non-amplification while chain verification states trust MUST NOT amplify. Clarify whether new independent root authority is intended, and prohibit implicit amplification.
- Define deterministic route selection and failure behavior across independent implementations.
- Define the evidence needed to distinguish an authorized request, recorded execution and independently observed effect.

## Independent participation

Reviewers are invited to submit counterexamples, competing implementations, reproducible fixtures and proposed corrections through GitHub issues or pull requests. Include the commit, inputs, expected result, actual result and assumptions. No commercial service should be required to evaluate the open protocol's published conformance fixtures. Preserve the existing Apache-2.0 license and governance process.

Start with [the core specification](../SPECIFICATION.md), [PCTR](../packages/pctr/README.md), [aggregation](../protocol/aggregation-spec.md), [scoring](../protocol/scoring-semantics.md) and [security acceptance](CFAV_SECURITY_ACCEPTANCE_2026-11-02.md).
