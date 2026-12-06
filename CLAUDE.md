# CLAUDE.md: how we build this app

## §1 Preamble

This project follows spec engineering. `spec.html` is the canonical input; the build reads it directly; `evals.md` is the check bar.

## §2 Durable tenets

- The spec is the source of truth; code is regenerated from it. A change in behaviour starts as a spec edit.
- The eval's checks come from the spec. The build never imports a tech-stack choice the spec does not list.
- One change per Surgical Fix, then re-run every check.
- **Scope.** Deliver what the spec asks for, at the scope it intends. If the ask looks wrong, say so in one sentence and keep building as asked. Never quietly narrow, widen or transform it.
- **Communication.** Lead with the outcome. Write summaries for a PM who stepped away, in complete sentences, with no arrow chains and no labels invented mid-session.
- **Checks.** Verification cases that a receipt cites are committed under `checks/<session>.mjs`. Other scratch checks are not committed.
- **Check facts before you offer choices.** When a choice depends on a fact you can look up (a price, a free tier, a limit, a licence), look it up first and give the user the answer with your recommendation. Reason: the user corrected a question that asked them to choose between cost options before free options were checked.
- **Ask only what blocks the next artifact.** Batch the remaining questions into one round, write the artifact, and list your defaults as open questions in it. Reason: the user stopped an interview that ran past the point where the artifact could be written.

## §3 Workflow map

S1 spec → S2 build → S3 eval → S4 debug → S5 strip. Each stage reads upstream artifacts only.

## §4 Artifact map

| path | what lives there | written by |
|---|---|---|
| `docs/spec.html` | the six-part spec | S1, updated by S2–S4 |
| `docs/spec-summary.json` | machine-readable summary | S1 |
| `docs/evals.md` | the checks S3 runs | S1, grown by S3 |
| `docs/ambiguity-audit.html` | flags from the independent spec read | /ambiguity-audit |
| `docs/feature-list.json` | features, each citing its spec line | S2 decomposer |
| `docs/app-spec.json` | pinned foundation | S2 initializer |
| `docs/eval-results.html` | scorecard, traces, patterns, actions | S3 |
| `docs/debug-log.html` | one receipt per fix | S4 |
| `docs/claude-progress.txt` | the trace: one line per artifact, with why | every stage |

## §5 Cross-stage rules

- The eval reads the spec, not the code.
- `CLAUDE.md` never carries product content.
- Per-feature traceability goes through `feature-list.json`.
