---
form: note
kind: field_note
title: "Antigravity 2.0 Model Routing: Neon and the December 2026 Price Cliff"
description: Updated snapshot of Antigravity 2.0 quota pools, Gemini 4 API token rate shifts, 1:1 Hydrogen complexity routing, coach-only pro subagents, and clean-room audit pairing.
published_on: 2026-12-01
---

When frontier reasoning doubles in cost overnight, defaulting daily coding to flagship models burns through pool capacity on routine diffs. Routing every task through one workhorse keeps frontier auditors uncontaminated without starving everyday throughput.

As of **December 2026**, Antigravity 2.0 routes work across **two cloud quota pools**, **1:1 `Hydrogen` complexity mapping**, **restricted host subagents**, and a **local LAN offload**, replacing the November snapshot's retired `Gemini 4 Argon`, `Gemini 3.8 Flash`, and `GPT-OSS 120B` roster.

## 1. Quota Pools, Token Economics & Host Dispatch

Cloud capacity splits across two rate-limit pools alongside local inference and host-managed subagents:

| Surface | Active Models / Tiers | API Rate (In / Out per 1M) & Role |
| :--- | :--- | :--- |
| **Pool A (Google)** | `Gemini 4 Hydrogen` (`Low`–`XHigh`), `Gemini 4 Neon` (`Low`–`XHigh`), `Gemini 4 Carbon` (`Low`–`High`), `Orchestrator` | `Hydrogen` ($1.50/$7.50) daily coding; `Neon` ($3/$15) primary audits; `Carbon` ($4/$20, thinking billed as output) escalated frontier; `Orchestrator` barred from stamps. |
| **Pool B (Partner)** | `Claude Sonnet 5.5` (`Low`–`High`), `Claude Opus 5.5` (`Low`–`High`) | Cross-pool audits (`Sonnet` primary), deep forensics (`Opus`), and Pool A relief. |
| **Local LAN** | Self-hosted `3B` / `7B` coder | Zero-cloud-quota pre-commit diff linting and commit synthesis. |
| **Host Subagents** | `flash_lite`, `flash`, `pro` (`inherit` banned) | `flash_lite` utility only; `flash` Low/Med sub-issue critics; `pro` concept coach only. |

**`Carbon`'s post-promotional 2x price cliff** (`$4/$20` per 1M tokens, with thinking tokens billed as output) and **`Neon`'s `$3/$15` launch** alongside **`$1.50/$7.50` `Hydrogen`** reshape daily defaults:

- **1:1 `Hydrogen` authoring**: `Low`, `Medium`, `High`, and `Very High` complexity map 1:1 onto `Hydrogen`'s four thinking bands (`Low`, `Medium`, `High`, `XHigh`), eliminating routine `Carbon` spend and keeping `Neon` and `Carbon` uncontaminated for audits.
- **Explicit effort stamps**: Commits, branches, and audits record `<family>-<effort>` on Gemini 4 models; bare family names, `Carbon-XHigh` (nonexistent), retired models, and dynamic routers are rejected.
- **Coach-only `pro` subagents**: Omitted `Model` and `inherit` remain banned everywhere; `flash_lite` is retired from critics (`flash` minimum for Low/Med sub-issues); and `pro` is denied across Right-Hand Side (RHS) execution branches, restricted strictly to Left-Hand Side (LHS) concept coaching unless explicitly authorized.

## 2. Clean-Room Audit Pairing & Safety Valves

Non-escalated Low/Medium sub-issues targeting an Epic branch use a `flash` critic (`Hydrogen-High` at runtime). All `High+` PRs, Epics, guarded paths, and standalone trunk PRs halt at the Authoring Boundary for an isolated clean-room audit restricted to **`[Neon, Sonnet, Carbon, Opus]`**:

| Authoring Model | Permitted Clean-Room Auditors | Disallowed / Guarded Pairings |
| :--- | :--- | :--- |
| **`Hydrogen`** (`Low`–`XHigh`) | `Neon` (`Med`/`High`/`XHigh`), `Sonnet`, `Opus`, `Carbon` (`Med`/`High`) | `Hydrogen`, `*-low`, retired models, and dynamic routers. |
| **`Neon`** (`Low`–`XHigh`) | `Sonnet`, `Opus`, `Carbon` (`Med`/`High`), `Neon` (min `Neon-High`, `ReviewerEffort >= AuthorEffort`) | `Hydrogen`, `*-low`, lower-effort `Neon`, and routers. |
| **`Sonnet`** (`Low`–`High`) | `Neon` (`Med`/`High`/`XHigh`), `Opus`, `Carbon` (`Med`/`High`) | `Sonnet`, `Hydrogen`, `*-low`, and routers. |
| **`Carbon`** (`Low`–`High`) | `Sonnet`, `Opus`, `Carbon` (`ReviewerEffort >= AuthorEffort`, non-`Low`) | `Neon` (lower rank), `Hydrogen`, `*-low`, lower-effort `Carbon`, and routers. |
| **`Opus`** (`Low`–`High`) | `Neon-XHigh`, `Carbon` (`Med`/`High`) | `Opus`, `Sonnet` (down-tier), `Neon-Low`/`Med`/`High`, `Hydrogen`, and routers. |

Clean-room pairing prioritizes **`Neon` (`Medium`/`High`) and `Sonnet`** ahead of `Carbon` and `Opus`, keeping `Opus` out-of-band for deep forensics rather than routine PRs.

## 3. Pros & Cons

**Pros**
- **Price-cliff insulation**: 1:1 `Hydrogen` routing ($1.50/$7.50) shields daily coding from `Carbon`'s 2x jump ($4/$20) while leaving `Neon` ($3/$15) and `Carbon` fresh for audits.
- **Tighter subagent discipline**: Coach-only `pro` and `flash`-minimum critics cut wasted parent-quota burn and small-model sycophancy.
- **Rank-safe clean-room pairing**: `[Neon, Sonnet, Carbon, Opus]` rules with effort-floor safety valves prevent down-tier or self-stamped audits.

**Cons**
- **Pool A concentration**: `Hydrogen`, `Neon`, and `Carbon` still share Google's Pool A quota, making `Sonnet` essential when Pool A tightens.
- **Strict stamp hygiene**: Requiring `<family>-<effort>` on every commit and audit adds friction compared to bare model labels.
- **No RHS `pro` fallback**: Denying `pro` on execution branches forces structural deadlocks to halt or demote to LHS coaching instead of escalating mid-flight.
