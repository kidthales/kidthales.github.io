---
form: note
kind: field_note
title: "Right-Hand Side Execution: Gates, Clean-Room Audits, and CI Receipts"
description: Separation of powers in RHS execution via operator gates, atomic checkpoints, clean-room audits, and sealed CI receipts.
published_on: 2026-11-19
errata:
  - on: 2026-12-01
    class: clarification
    note: Clarified RHS swarm mutation blocks for single-agent accountability, explicit <family>-<effort> + multi-author high-water-mark attribution, author-staged audit file blocks, and Neon/Sonnet-first clean-room pairing (>= effort on Neon [min High] and Carbon).
---

Self-reviewing agents optimize for plausibility over truth, dumping subtle defects onto human review.

During **Right-Hand Side (RHS)** execution, **separation of powers** splits duties: authors propose and checkpoint; isolated auditors falsify; sealed receipts attest; operators govern intent and trunk merges.

## 1. Operator Gates & Single-Agent Accountability

Each branch has one owning session and pauses at explicit human boundaries:

| Gate / Checkpoint | Enforced Contract | Authority |
| :--- | :--- | :--- |
| **Branch Hold** | Checkout `src-<base>/<type>/<id>-<slug>`, mark `In Progress`, halt before edits. | Operator (`go`) |
| **Checkpoints** | Per-checkbox commit (`targeted tests`, local-LLM lint/fallback, bot author, `<family>-<effort>` stamp, secret scrub) syncing issue + draft PR. | Author |
| **Sub-Issue Merge** | Verified sub-issues squash-merge to Epic branch and move to `In QA`. | Author |
| **Trunk & `Done`** | Trunk merges and `In QA -> Done` closures require `--operator-approved`. | Operator |

Execution guardrails block multi-agent `swarm` mutations on RHS branches so single-agent ownership prevents conflicting edits and keeps commits, tiers, and checkboxes traceable. Branches record explicit `<family>-<effort>` author attribution and enforce a multi-author high-water mark so follow-up commits by a lower tier cannot downgrade the required auditor. Checkpoints run targeted unit tests only; full CI waits for clean-tree verification.

## 2. Clean-Room Audits & Runner-Sealed CI Receipts

Verification scales with risk while blocking self-approval and forged local test claims:

| Path / Risk Tier | Verification Mechanism | Independence & Binding |
| :--- | :--- | :--- |
| **Non-escalated Low / Med Sub-Issue** | Tier-1 subagent critic (`flash` min; `flash_lite` retired). | Dispatched critic; stamped to head SHA. |
| **High+ / Epic / Trunk** | Tier-2 falsification bundle + isolated audit (`PASS`/`REVISE`/`BLOCK`). | `Neon`/`Sonnet`-first `Author != Reviewer` (`>= effort` on `Neon` [min `High`] / `Carbon`); weak/router barred. |
| **Local CI** | In-process runner on `dirty: 0` sealing a Schema v2 receipt. | Bound to SHA, log hash, and all gates. |

### The Absolute Authoring Boundary

For `High+`, Epics, trunk PRs, and guarded paths, a bundler emits a falsification packet:
- A `60/40` test-prioritized diff omitting lockfiles and generated noise.
- Deduplicated prior reviews, the issue MVP spec, and guarded-path flags.

Then the **authoring session halts**—guards block author-staged audit files so an author cannot pre-write its own verdict. An isolated clean-room session with zero shared trajectory enforces `Neon`/`Sonnet`-first `Author != Reviewer` pairing (with same-tier fallback requiring `>= effort` on `Neon` [min `High`] or `Carbon`, evaluated against the branch's multi-author high-water mark; weak, down-tier, and router models barred) and records `PASS`, `REVISE`, or `BLOCK` on the head SHA—undrafting only on `PASS`.

### Tamper-Evident CI Attestation

Passing `--local-ci` without a sealed receipt fails immediately. The runner executes on `dirty: 0`, captures the log, verifies every gate is `pass` or allowlisted `not-applicable`, and hashes the transcript into a SHA-bound Schema v2 receipt.

## 3. Pros & Cons

**Pros**
- **Protected attention**: Clean-room falsification and SHA-bound receipts catch subtle defects before trunk review.
- **Crisp accountability**: Single-agent branches and 1:1 checkbox commits keep progress and regressions traceable.
- **Unforgeable CI**: Clean-tree runs and transcript hashes block rubber-stamped or partial suites.

**Cons**
- **Handoff latency**: Branch Hold and Authoring Boundary gates add explicit operator and session turns.
- **Audit quota burn**: Clean-room `Neon`/`Sonnet`-first `Author != Reviewer` pairing (or `>= effort` on `Neon` [min `High`] / `Carbon`) spends extra frontier capacity on `High+` and trunk PRs.
- **Strict tree hygiene**: Sealing on `dirty: 0` rejects runs when untracked or unstaged files remain.
