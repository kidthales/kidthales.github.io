---
form: note
kind: field_note
title: "Antigravity 2.0 Model Routing: Neon and the December 2026 Price Cliff"
description: Updated snapshot of Antigravity 2.0 quota pools, Gemini 4 API token rate shifts, {Medium, High} Gemini Helium routing, coach-only pro subagents, and clean-room audit pairing.
published_on: 2026-12-01
errata:
  - on: 2026-12-18
    class: correction
    fields: [description]
    note: "Updated Pool A roster, routing bullets, audit pairing table, and pros/cons for the {Medium, High} effort clamp and Gemini Helium rollout: Helium (helium-medium / helium-high) is the primary workhorse default alongside deprecated Hydrogen rollout coexistence, sub-medium (*-minimal / *-low) tiers are hard-banned on new commits/branches/audits, and *-xhigh is restricted to break-glass opt-in or Opus clean-room audit fallback (neon-xhigh)."
---

When frontier reasoning doubles in cost overnight, defaulting daily coding to flagship models burns through pool capacity on routine diffs. Routing every task through one workhorse keeps frontier auditors uncontaminated without starving everyday throughput.

As of **December 2026**, Antigravity 2.0 routes work across **two cloud quota pools**, **`{Medium, High}`-clamped `Gemini Helium` defaults** (with `Hydrogen` deprecated-but-permitted during rollout coexistence), **restricted host subagents**, and a **local LAN offload**, replacing the November snapshot's retired `Gemini 4 Argon`, `Gemini 3.8 Flash`, and `GPT-OSS 120B` roster.

## 1. Quota Pools, Token Economics & Host Dispatch

Cloud capacity splits across two rate-limit pools alongside local inference and host-managed subagents:

| Surface | Active Models / Tiers | API Rate (In / Out per 1M) & Role |
| :--- | :--- | :--- |
| **Pool A (Google)** | `Gemini Helium` (`Medium`/`High`; `XHigh` break-glass), `Gemini 4 Hydrogen` (deprecated coexistence, `Medium`/`High`; `XHigh` break-glass), `Gemini 4 Neon` (`Medium`/`High`; `XHigh` break-glass/`Opus` fallback), `Gemini 4 Carbon` (`Medium`/`High`), `Orchestrator` | `Helium` (`helium-medium`/`helium-high`) primary daily coding (~40% lower output token burn vs. `Hydrogen` ($1.50/$7.50)); `Neon` ($3/$15) primary audits; `Carbon` ($4/$20, thinking billed as output) escalated frontier; `Orchestrator` barred from stamps. |
| **Pool B (Partner)** | `Claude Sonnet 5.5` (`Medium`/`High`), `Claude Opus 5.5` (`Medium`/`High`) | Cross-pool audits (`Sonnet` primary), deep forensics (`Opus`), and Pool A relief. |
| **Local LAN** | Self-hosted `3B` / `7B` coder | Zero-cloud-quota pre-commit diff linting and commit synthesis. |
| **Host Subagents** | `flash_lite`, `flash`, `pro` (`inherit` banned) | `flash_lite` utility only; `flash` Low/Med sub-issue critics; `pro` concept coach only. |

**`Carbon`'s post-promotional 2x price cliff** (`$4/$20` per 1M tokens, with thinking tokens billed as output), **`Neon`'s `$3/$15` launch**, and the **`2026-12-18` `Gemini Helium` rollout** reshape daily defaults:

- **Clamped `{Medium, High}` `Helium` authoring**: Empirical telemetry falsified 1:1 `Low`–`XHigh` mapping: sub-medium (`*-minimal`/`*-low`) triggers costly rework loops while `*-xhigh` compounds thinking-token spend across tool loops. `Low`/`Medium` route to **`helium-medium`** and `High`/`Very High`/Epic route to **`helium-high`** (keeping `hydrogen-medium`/`hydrogen-high` deprecated-but-permitted during rollout coexistence), reserving `Neon` and `Carbon` for clean-room audits.
- **Explicit `{Medium, High}` stamps & `*-xhigh` break-glass**: Commits, branches, and audits record `<family>-<effort>` within `{Medium, High}`. Sub-medium **`*-minimal` / `*-low`** tiers are hard-banned on new authoring and audits (retained solely for historical stamp verification); `*-xhigh` (`helium-xhigh`, `hydrogen-xhigh`, `neon-xhigh`) is gated behind break-glass confirmation (except `neon-xhigh` auditing `Opus`); `Carbon-XHigh`/`Sonnet-XHigh`/`Opus-XHigh` (nonexistent), retired models (`flash`, `argon`), and dynamic routers are rejected.
- **Coach-only `pro` subagents**: Omitted `Model` and `inherit` remain banned everywhere; `flash_lite` is retired from critics (`flash` minimum for Low/Med sub-issues); and `pro` is denied across Right-Hand Side (RHS) execution branches, restricted strictly to Left-Hand Side (LHS) concept coaching unless explicitly authorized.

## 2. Clean-Room Audit Pairing & Safety Valves

Non-escalated Low/Medium sub-issues targeting an Epic branch use a `flash` critic (`helium-high`, or legacy `hydrogen-high`, at runtime). All `High+` PRs, Epics, guarded paths, and standalone trunk PRs halt at the Authoring Boundary for an isolated clean-room audit restricted to **`[Neon, Sonnet, Carbon, Opus]`**:

| Authoring Model | Permitted Clean-Room Auditors | Disallowed / Guarded Pairings |
| :--- | :--- | :--- |
| **`Helium`** (`Med`/`High`; `XHigh` break-glass) | `Neon` (`Med`/`High`, break-glass `XHigh`), `Sonnet`, `Opus`, `Carbon` (`Med`/`High`) | `Helium`, `Hydrogen`, `*-minimal`/`*-low`, retired models, and dynamic routers. |
| **`Hydrogen`** (deprecated; `Med`/`High`, `XHigh` break-glass) | `Neon` (`Med`/`High`, break-glass `XHigh`), `Sonnet`, `Opus`, `Carbon` (`Med`/`High`) | `Hydrogen`, `Helium`, `*-minimal`/`*-low`, retired models, and dynamic routers. |
| **`Neon`** (`Med`/`High`; `XHigh` break-glass) | `Sonnet`, `Opus`, `Carbon` (`Med`/`High`), `Neon` (min `Neon-High`, `ReviewerEffort >= AuthorEffort`) | `Helium`, `Hydrogen`, `*-minimal`/`*-low`, lower-effort `Neon`, and routers. |
| **`Sonnet`** (`Med`/`High`) | `Neon` (`Med`/`High`, break-glass `XHigh`; `Neon-High` min vs `Sonnet-High`), `Opus`, `Carbon` (`Med`/`High`) | `Sonnet`, `Helium`, `Hydrogen`, `*-minimal`/`*-low`, and routers. |
| **`Carbon`** (`Med`/`High`) | `Sonnet`, `Opus`, `Carbon` (`ReviewerEffort >= AuthorEffort`, non-sub-medium) | `Neon` (lower rank), `Helium`, `Hydrogen`, `*-minimal`/`*-low`, lower-effort `Carbon`, and routers. |
| **`Opus`** (`Med`/`High`) | `Neon-XHigh` (`Opus` fallback), `Carbon` (`Med`/`High`) | `Opus`, `Sonnet` (down-tier), `Neon-Minimal`/`Low`/`Med`/`High`, `Helium`, `Hydrogen`, and routers. |

Clean-room pairing prioritizes **`Neon` (`Medium`/`High`) and `Sonnet`** ahead of `Carbon` and `Opus`, keeping `Opus` out-of-band for deep forensics rather than routine PRs.

## 3. Pros & Cons

**Pros**
- **Price-cliff insulation & rework avoidance**: Clamped `{Medium, High}` `Helium` routing shields daily coding from `Carbon`'s 2x jump ($4/$20), trims output token burn relative to `Hydrogen`, and avoids sub-medium rework loops while leaving `Neon` ($3/$15) and `Carbon` fresh for audits.
- **Tighter subagent discipline**: Coach-only `pro` and `flash`-minimum critics cut wasted parent-quota burn and small-model sycophancy.
- **Rank-safe clean-room pairing**: `[Neon, Sonnet, Carbon, Opus]` rules with `{Medium, High}` effort-floor safety valves prevent down-tier or self-stamped audits.

**Cons**
- **Pool A concentration**: `Helium`, `Hydrogen`, `Neon`, and `Carbon` still share Google's Pool A quota, making `Sonnet` essential when Pool A tightens.
- **Strict stamp hygiene**: Requiring `<family>-<effort>` within `{Medium, High}` (plus break-glass confirmation for `*-xhigh`) adds friction compared to bare model labels.
- **No RHS `pro` fallback**: Denying `pro` on execution branches forces structural deadlocks to halt or demote to LHS coaching instead of escalating mid-flight.
