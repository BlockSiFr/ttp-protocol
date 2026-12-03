<p align="center">
  <img src="assets/ttp-hero.svg" alt="Trust Transfer Protocol — Trust-Before-Execution for AI agents and non-human identities" width="100%">
</p>

<p align="center">
  <a href="https://github.com/BlockSiFr/ttp-protocol/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/BlockSiFr/ttp-protocol/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-Apache--2.0-0066CC?style=flat-square&labelColor=0A0A0F"></a>
  <a href="https://www.npmjs.com/package/@blocksifr/pctr"><img alt="npm" src="https://img.shields.io/npm/v/@blocksifr/pctr?style=flat-square&labelColor=0A0A0F&color=00D4FF"></a>
</p>

<p align="center">
  <strong>Transfer trust. Keep authority bounded. Verify the chain.</strong><br>
  TTP is an open protocol for evaluating whether a chain of trust is sufficient to rely on an AI agent's actions.
</p>

<p align="center">
  <a href="#quickstart"><b>Run the demo</b></a> &nbsp;·&nbsp;
  <a href="SPECIFICATION.md"><b>Protocol spec</b></a> &nbsp;·&nbsp;
  <a href="docs/IMPLEMENTATION_STATUS.md"><b>Implementation status</b></a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md"><b>Contribute</b></a>
</p>

---

Your agent can have valid credentials and still be about to do the wrong thing.

```
Objective  ->  Trust Route  ->  Consequence Preview  ->  Execution Authority  ->  Protected Action  ->  Receipt
```

## Start here

**TTP — Trust Transfer Protocol** is the open protocol layer for evaluating trust across agents, tools, and delegated execution chains. It does not replace identity or authorization, and TTP alone does not enforce an action at the effect boundary.

The fastest way to inspect the reference implementation is to clone the repository and run its local demo. This demo is for local, non-production evaluation; read [Security](#security) before using any component to protect real actions.

```bash
git clone https://github.com/BlockSiFr/ttp-protocol.git
cd ttp-protocol
npm install
npm run demo
```

**PCTR** — Protected Consequence Trust Routing — is the companion developer-facing tool. It maps agents, tools, and actions to the consequences they can reach, then evaluates which routes and controls are appropriate. It answers three questions, in this order:

| | Question | Command |
| --- | --- | --- |
| **1. Consequence** | What can this action cause? | `pctr preview <action>` |
| **2. Route** | Which trustworthy agent path may get there? | `pctr route <action>` |
| **3. Authority** | Is this exact execution allowed right now? | `pctr protect <action>` |

```bash
npx @blocksifr/pctr init   # discover agents and tools, write pctr.json
npx @blocksifr/pctr scan   # what consequences can they reach?
```

No agents in the project? `init` says so rather than inventing any; `--example` writes a
worked example that every view labels as made-up.

<p align="center">
  <img src="assets/pctr-scan.svg" alt="pctr scan finds five agents, three tools and four potential actions, and reports one critical protected consequence" width="100%">
</p>

`pctr scan --share` turns that into Markdown you can paste into a pull request, and
`packages/pctr/examples/pctr-scan.yml` runs it on every PR as a comment.

No account or required cloud connection once installed: local workbench state stays in `./pctr.json` and `./.pctr`. Initial `npx` package retrieval may require access to npm. Three flagship capabilities sit on top of that graph — the **Consequence Twin** (`pctr preview`), **TrustRoute Autopilot** (`pctr route`), and the **Agent Time Machine** (`pctr replay`, `pctr explain`) — with Ed25519-signed receipts, read-only probes that measure a consequence instead of declaring it, adapters for the common agent frameworks, and an effect boundary (`pctr serve`) that verifies authority in its own process. See the [PCTR README](packages/pctr/README.md), `npm run demo:pctr` and `npm run demo:pctr-fabric`.

PCTR routes to the consequence. TTP binds the authority for the exact execution that reaches it.

**CFAV security update (November 2, 2026):** Source-level signer-identity, evidence, consequence and replay hardening landed in [PR #77](https://github.com/BlockSiFr/ttp-protocol/pull/77). An independent [Go verifier](sdk/go/README.md) and Node-to-Go signed authority/receipt conformance checks landed in [PR #79](https://github.com/BlockSiFr/ttp-protocol/pull/79). Ordinary CI passes. The separate [GitHub Governed Execution workflow](https://github.com/BlockSiFr/ttp-protocol/actions/workflows/governed-execution.yml) is still **fail closed** without configured runtime secrets and an independently reviewed deployment. See [CFAV acceptance matrix](docs/CFAV_SECURITY_ACCEPTANCE_2026-11-02.md). Signed receipts substantiate what was authorized and recorded, not necessarily an independently observed target effect.

## BlockSiFr Control

> **Your AI has credentials. BlockSiFr gives it boundaries.**
>
> Same identity. Same permission. Different consequence. Different decision.

**BlockSiFr Control** is the commercial product for production enforcement, in the
**Execution Control Infrastructure** category, powered by **Consequence Intelligence**.
TTP and PCTR are the open protocol and reference-tooling layers beneath it, Apache-2.0,
and stay that way — see [NOTICE](NOTICE) for the royalty-free grant.

**Public launch: January 6, 2027. Early access is open now** for organizations, builders,
design partners and strategic partners: [hello@blocksifr.com](mailto:hello@blocksifr.com).

**Put an action under Control.**

## Under the hood: the Trust Transfer Protocol

**TTP is a draft open protocol for machine chain trust:** proving whether the chain behind an AI agent, copilot, workflow, pipeline, API, service account, or non-human identity is trustworthy enough to be relied on, before downstream authority and execution decisions occur.

Identity proves *who* is acting. Authorization defines *what* was assigned. **TTP establishes whether the chain behind this action deserves reliance, right now** — before any downstream authority or execution decision is made.

An *isnad* is a chain of transmission: who received what from whom, and whether each link is sound. An autonomous action has the same shape — a model acted on a prompt, handed to a tool, through a workflow, carrying authority delegated by a person no longer in the room. TTP evaluates that chain, and grades it rather than returning a boolean. See [Chain Trust Model](SPECIFICATION.md#chain-trust-model).

| Layer | Responsibility |
| --- | --- |
| **TTP** | Machine isnad / chain trust |
| **SCIM-RE** | Runtime identity and authority schema |
| **RAP** | Authority decision engine |
| **Execution Exchange** | Downstream enforcement / control plane |
| **CortexTrace** | Evidence and trace capture |
| **ExecutionReceipts** | Cryptographic proof objects |

TTP establishes whether a chain deserves reliance. Downstream authority systems decide whether execution may proceed.

OAuth standardized delegated access. SCIM standardized identity provisioning. **TTP proposes an open trust-before-execution protocol for autonomous systems.** It is a platform-agnostic trust protocol — bring any agent, IdP, gateway, or workflow.

<p align="center">
  <img src="assets/diagrams/protocol-loop.svg" alt="Identity, Attestation, Trust Evaluation, Runtime Authority Gate, Decision, Execution Receipt" width="100%">
</p>

## Why TTP Exists

Software is moving from advising to acting. Agents call tools, copilots trigger workflows, pipelines modify production, service accounts move data. The old model — `authenticate → authorize → execute → log` — never asks the question that matters at runtime:

> **Should this specific action execute right now, given how trustworthy the actor is at this moment?**

<p align="center">
  <img src="assets/diagrams/trust-gap.svg" alt="Identity asks who, Authorization asks what may be accessed, TTP asks whether this action should execute now" width="100%">
</p>

## How TTP Works

Trust is established from evidence, scored against a threshold, and checked at a runtime authority gate **before** the action runs. The gate consumes a trust proof, an authority grant, and the current decay state — then emits a decision and a signed receipt.

<p align="center">
  <img src="assets/diagrams/runtime-authority-flow.svg" alt="A request is evaluated by the runtime authority gate against trust, authority and decay, producing a decision and a receipt" width="100%">
</p>

### Runtime Decisions

A trust proof resolves into one of five outcomes. TTP establishes the trust context; downstream runtime authority systems enforce the decision.

<p align="center">
  <img src="assets/diagrams/decision-matrix.svg" alt="Decision outcomes: allow, throttle, step-up, escalate, deny" width="100%">
</p>

## First Example

Declare a subject, attach evidence, and require a trust threshold before the action is allowed:

```ttp
trust "invoice_agent" {
  subject     = agent:invoice-bot
  issuer      = trust-issuer:finance-control
  score       = 0.91
  decay       = exponential(halflife = 6h)   # trust weakens without fresh evidence
  scope       = [invoice.read, invoice.write]
  evidence    = [attestation:att-7b3c, receipt:rcpt-01J9F4]
}

policy "write_invoices" {
  action            = invoice.write
  require_trust     = 0.80                     # threshold the proof must clear
  on_below          = step-up                  # otherwise demand fresh attestation
  execution_policy  = gate                     # decide before execution, fail closed
  emit              = execution_receipt        # cryptographic proof of the decision
}
```

Trust does not stay still. Without fresh attestation it **decays** through `active → degraded → warning → critical`; a new attestation **recharges** it.

<p align="center">
  <img src="assets/diagrams/trust-decay-curve.svg" alt="Trust decays over time across active, degraded, warning and critical bands and is recharged by attestation" width="100%">
</p>

## Execution Receipts

Every decision produces a signed, hash-chained `ExecutionReceipt` — evidence, not a log line. It records what was decided, the trust state behind it, and the cryptographic basis to verify it later.

<p align="center">
  <img src="assets/diagrams/execution-receipt.svg" alt="Execution receipt with subject, action, resource, decision, trust score, references, signature and chain hash" width="660">
</p>

## Architecture

TTP is the foundation layer. Runtime governance, the authority gate, and the enterprise control plane build on it; agent frameworks, CI/CD, APIs, and copilots consume it.

<p align="center">
  <img src="assets/diagrams/architecture-stack.svg" alt="TTP architecture stack: protocol, SCIM-RE governance, runtime authority gate, execution exchange, consumers" width="860">
</p>

> TTP establishes trustworthiness. **SCIM-RE** structures runtime context, **RAP** evaluates authority, **Execution Exchange** enforces decisions, and **CortexTrace** records evidence. TTP does not enforce execution by itself — see [docs/COMMERCIAL_BOUNDARY.md](docs/COMMERCIAL_BOUNDARY.md).

## Integrations

Bring your existing agents — no rewrite, no IdP replacement. TTP wraps the boundary where an action happens.

<p align="center">
  <img src="assets/diagrams/integrations.svg" alt="Integration surfaces: GitHub Actions, CI/CD, API gateways, service accounts, Microsoft Copilot, Azure DevOps, LangChain, CrewAI" width="100%">
</p>

## Roadmap

<p align="center">
  <img src="assets/diagrams/roadmap.svg" alt="Roadmap phases from spec and reference through production hardening" width="100%">
</p>

## Quickstart

Run the local demo first to see the reference implementation's behavior:

```bash
npm run demo
```

Then run the test suite and inspect the protocol examples:

```bash
npm test
npm run ttp -- check examples/01-basic-agent.ttp
npm run ttp -- eval examples/02-trust-decay.ttp --subject agent:invoice_reviewer --at now
```

The demo and examples show reference behavior, not a production deployment or independent security certification.

`check` validates a `.ttp` file; `eval` evaluates a subject's trust at a point in time; `demo` prints reference decisions, trust scores, and `ExecutionReceipt` identifiers for local, non-production scenarios.

## Protocol Primitives

| Primitive | Meaning |
| --- | --- |
| **Subject** | The agent, service account, pipeline, API client, workload, or workflow being evaluated. |
| **TrustClaim** | A scoped statement that a Subject holds a trust score or state, issued by a trust issuer. |
| **AuthorityGrant** | A bounded right relied on only when trust, freshness, scope, and constraints are satisfied. |
| **Attestation** | Fresh evidence that the subject, credential, workload, or runtime context remains valid. |
| **TrustDecay** | The time-based weakening of trust when fresh evidence is absent. |
| **Delegation** | Bounded transfer of trust or authority from one subject to another. |
| **IsnadChain** | A verifiable chain of trust transmission from a rooted authority to the acting subject. |
| **TrustProof** | A structured proof that trust conditions were evaluated and satisfied — or not. |
| **RuntimeDecision** | A downstream enforceable decision: `allow`, `throttle`, `step-up`, `escalate`, `deny`. |
| **ExecutionReceipt** | A signed proof object recording the decision, trust state, authority basis, and receipt chain. |

## Open Protocol, Commercial Enforcement

Open-source TTP includes the protocol grammar, trustworthiness semantics, the trust-proof model, public schemas, example `.ttp` files, SDK primitives, a reference evaluator, and the TrustDecay model. Production enforcement — managed Runtime Authority Gate, the Execution Exchange control plane, HSM-backed signing, and the CortexTrace evidence engine — is commercial BlockSiFr infrastructure. The boundary is explicit in [docs/COMMERCIAL_BOUNDARY.md](docs/COMMERCIAL_BOUNDARY.md).

## Security

TTP is a protocol draft and reference implementation. **Do not use `cleartext-dev` proof mode in production.** Production trust establishment and enforcement require a trusted issuer registry, signed claims, replay protection, clock integrity, key rotation, tenant isolation, fail-closed enforcement, receipt signing, and audit retention. See [SECURITY.md](SECURITY.md), [THREAT_MODEL.md](THREAT_MODEL.md), and the [implementation-status matrix](docs/IMPLEMENTATION_STATUS.md) for the distinction between reference behavior, deployment requirements, and future hardening.

## Contributing

From a first issue to owning a protocol surface — the path is open and intentional. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/GOVERNANCE.md](docs/GOVERNANCE.md).

<p align="center">
  <img src="assets/diagrams/contributor-path.svg" alt="Contributor path: start here, good first issue, protocol RFC, runtime implementation, docs and examples, maintainer path" width="100%">
</p>

## License

[Apache-2.0](LICENSE) · A [BlockSiFr](https://blocksifr.com) open protocol · Trust-Before-Execution for autonomous systems.
