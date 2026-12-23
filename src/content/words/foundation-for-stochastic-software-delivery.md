---
form: essay
kind: essay
title: A Foundation for Stochastic Software Delivery
description: How one operator governs multi-silo software delivery across web, systems, and game development - encoding engineering judgment into deterministic gates for velocity without recklessness.
draft: false
published_on: 2026-12-22
---

I am late to the LLM game; chalk me up to that clique of consumers who never buy in on the first generation of a new product. Sure, I had tried a few half-hearted Copilot sessions here, some rounds with JetBrains Junie there, dabbled with Qwen models and Ollama - even implemented a local harness with `symfony/ai`. At first, I found it hard to separate the novelty of LLM code generation from any deliverable value, but as time moved on, and the frontier models evolved, I decided to re-evaluate the LLM value proposition.

I did not start with any kind of grand plan or manifesto; instead, I started from one pragmatic premise: use Google Antigravity as a single operating hub across every project. That meant spanning a personal software, web, and career silo (`kidthales`) and an independent game studio silo ([Agogpixel](https://agogpixel.com/)) - and at first, things did not go well:

- Identical prompts triggering non-deterministic behavior: will the agent commit and push, do a local-only commit, leave a dirty working tree, or rubber-stamp its own broken diff? Spin the wheel!
- Confident subagent misrouting: agents fanning out subagents, all billing top-tier inference, on a seemingly ad-hoc basis.
- Multi-repo and cross-silo drift as active repositories scaled: lessons learned in one silo or project would not be synced with a similar project in another silo. DRY violations.

Any delivery velocity I gained was taxed by rework and drift, burning more compute than necessary. Every guardrail in `foundation`, the delivery harness I built around that hub, is scar tissue grown empirically from closing those failure modes one by one. Experienced hands alone don't tame a probabilistic model if judgment lives only in ad-hoc chat prompts.

> **Experienced judgment encoded into deterministic gates delivers velocity without recklessness.**

## 1. The Workbench, Fixed-Pool Economics, and Model Churn

Following a game-studio layoff, I found myself with a bit of runway - figuring a volatile job market would eventually turn, I took the time to learn LLM-driven development by proving out a few ideas and prototypes. Choosing Google as my primary LLM provider was partly circumstance (an existing Google Workspace domain and billing setup) and partly a bet (that despite Google getting caught flat-footed early, its infrastructure discipline would close the gap). The final push came from failing to get comfortable with any one IDE + LLM plugin combination, paired with Linus Torvalds' candid note on using Google Antigravity for the Python visualizer in [AudioNoise](https://github.com/torvalds/AudioNoise).

*Great, go to checkout*. Now I've got access to a fixed, albeit high-ceiling, subscription across two quota pools: **Google Pool A** (consisting of Gemini 4 element tiers like `Helium`, `Neon`, and `Carbon`) and **Anthropic Pool B** (`Sonnet` and `Opus`). There is a steep price cliff moving up to the heavier frontier models, and inefficiencies get compounded, consuming a weekly quota long before the week is out. Quota discipline and economics quickly became my primary focus; assigning a complexity level to an issue, and then mapping that complexity level to an LLM thinking/effort level, bore out some hard truths:

- Sub-medium (`Minimal`/`Low`) thinking levels lead to shallow misses and rework.
- `XHigh` (arguably as much a benchmark/marketing knob as a daily coding mode) compounds billed thinking tokens across tool loops.

As a result, `foundation` clamps daily authoring to `{Medium, High}` on a single lean workhorse tier (`Helium`), banning sub-medium effort outright and gating `XHigh` behind explicit break-glass confirmation.

Additionally, model churn is a reality. Abstracting a role (e.g. `Workhorse` vs. `Clean-Room Auditor`) from hard-coded model SKUs (e.g. retired `Flash` vs. deprecated `Hydrogen` vs. active `Helium`) will reduce maintenance overhead. Take a look at [Antigravity's November and December 2026 model-routing churn](/words/antigravity-2-model-routing-december-2026/) for an idea of how fast the roster shifts.

<figure>
  <img
    src="/images/words/foundation-for-stochastic-software-delivery/fig-1-routing-and-churn.svg"
    alt="Diagram of two cloud quota pools, clamped Medium and High effort bands on the Gemini Helium workhorse, clean-room frontier audit escalation, and capability-role insulation across model generations."
    width="960"
    height="540"
    loading="lazy"
  />
  <figcaption>
    Figure 1: Clamped <code>{Medium, High}</code> workhorse routing and capability-role insulation across model churn.
  </figcaption>
</figure>

> With spare hardware on the network, a LAN offload could be a benefit. In my case, I can support local `3B` and `7B` models on a secondary device (Ollama host) - ultimately, it's a drop in the bucket when it comes to overall token throughput, and I keep it constrained to commit grooming and reviewing. However, proving out how Antigravity can work with my local LAN hardware has left the door open to future RAG and data-lake exploration.

## 2. Multi-Silo Topology and the 3&times;3 Context Budget

For the last decade, I've paid the bills via backend and live-ops engineering: monoliths, microservices, migrations, you name it. Working across 20+ active repositories that cut across teams and domains taught me to prize immediate, high-signal visibility into project state and work orders - right alongside reusing hard-won operational lessons without copy-paste drift or cross-contaminating business concerns.

I anchored that setup in Antigravity's plugin system, which discovers plugins from a single directory in user home (`~/.gemini/config/plugins`). Pointing that path through one shared host NTFS junction (a least-privilege directory link on Windows) lets one foundry repo serve universal governance via `foundation` alongside domain toolkits like `agm-engine-kit` (`agogpixel`) and `resumai` (`kidthales`). Think of those plugins as the root and trunk of a tree: each silo (`kidthales` vs. `agogpixel`) branches off as its own silo-hub repository (`kidthales-projects` and `agogpixel-studio`), while day-to-day projects sit underneath as leaf repositories. Whenever I open a leaf project in Antigravity, I pair its workspace roots as `[<silo-hub>, <leaf-repo>]` - isolating cross-silo writes while keeping shared standards in reach.

With Antigravity's 3-layer project scoping locked in, my attention shifted to LLM rule and skill management. I have a semi-glib kernel of wisdom to share: *everything is data, anything can be an API*. Well, I think the way LLMs learn and persist via text files touches both of those rails:

- Rule-mutation commands like `/learn` require discipline to avoid disjoint or colliding edits; concurrent races on rule and skill file writes are a recipe for disaster.
- Expired, contradictory rules in a prompt file are no more benign than corrupt rows in a live production CSV or schema - every turn injects that payload straight into the model call.

Across each scope layer, three disclosure tiers arise naturally: always-on `<=3`-line invariants, on-demand skills, and reference docs. Crossing those three disclosure tiers with the three scope layers yields a [3x3 matrix of progressively loaded context](/words/three-layer-rule-and-skill-system/). Pairing `.learn.lock` with `foundation`'s fail-closed budget check (net-zero entropy at the `12 KB` `AGENTS.md` cap) forces a deliberate trade-off whenever a new rule arrives: either retire an older invariant, or push operational detail down into on-demand skills and reference docs.

The astute among you may have noticed and wondered - if I have a Layer 1 plugin like `agm-engine-kit`, which is for `agogpixel` [Action Game Maker](https://godotengine.org/showcase/action-game-maker/) (AGM) game development, its always-on rules will be wasting the context in `kidthales` scoped projects. And you would be correct. To solve this, I structured `agm-engine-kit` to use `~2.6 KB` of always-on rules (stopping models from mangling binary visual script files as text or overriding AGM's tuned C++ physics) while deferring `~84 KB` of ClassDB/sample skills and MCP tooling on demand. As to efficacy, I ported and enhanced an old Phaser 3 game-jam entry of mine to AGM (with HTML5 export) as [Escape from Cygnus X-1](https://agogpixel.itch.io/escape-from-cygnus-x-1). Outside some initial shader exploration, I did not touch a single visual script or GDScript file myself. In fact, this freed up time for me to write three original multi-track MIDI compositions to really tie the demo together. Decent.

<figure>
  <img
    src="/images/words/foundation-for-stochastic-software-delivery/fig-2-silo-topology-and-context.svg"
    alt="Diagram of the host NTFS plugins junction feeding shared governance and specialized plugins into isolated kidthales and agogpixel silos across 3 scope layers and 3 progressive-disclosure tiers."
    width="960"
    height="560"
    loading="lazy"
  />
  <figcaption>
    Figure 2: Host plugin junction topology across isolated silos (<code>kidthales</code> and <code>agogpixel</code>) paired with the 3-layer &times; 3-tier context budget.
  </figcaption>
</figure>

> Pairing `[<silo-hub>, <leaf-repo>]` also lets public repos like [Picotol](https://github.com/kidthales/picotol) exclude `.agents/` and `AGENTS.md` - open source stops feeling open if you bake frontier-LLM subscription assumptions directly into the project.

## 3. Left-Hand Side: Proportional Discovery Before Code

A couple of years ago I was on vacation and picked up Eben Hewitt's book *Semantic Software Design* ([O'Reilly](https://www.oreilly.com/library/view/semantic-software-design/9781492045946/)). I gave it the once-over, and thought that the disciplined approach to **Left-Hand Side (LHS)** problem-space semantics and **Right-Hand Side (RHS)** solution-space execution was quite potent, but not practicable for my circumstance at that time. Now LLMs provide an opportunity to reduce the boilerplate work that surrounds codifying LHS semantics: project forces, architectural *parti* (core organizing concept), entity-state matrices, and trade-off scorecards.

Granted, not every issue or problem is going to need full-blown planning ceremony; I assign 3 tracks that can also correspond to stakeholder blast radius:

- **Track A**: Full suite of LHS semantic planning. Reserved for structural work that Engineering Managers, PMs, and CTOs actively care about because its design trade-offs shape major deliverables.
- **Track B**: A lightweight LHS pass for active product features that need to balance planning overhead against delivery velocity.
- **Track C**: Zero LHS overhead for routine deterministic fixes, dependency bumps, and triage.

Leadership normally ignores **Track C** work - right up until a bug turns into a live-ops outage requiring root-cause analysis and an incident report, which immediately promotes it to **Track B** or **Track A**.

With the 3 LHS tracks determined, I next turned my attention to gating the handoff to the RHS. I think it's safe to say we've all had the experience of chatting with an LLM, saying something innocuous like "option B sounds reasonable", then watching the agent run an uninvited dev spike across a previously pristine project worktree. Isolating throwaway spikes to an untracked `scratch/` directory and forbidding issue/branch/file mutations until explicit promotion protects the working tree and preserves operator room for "sober second thought" before committing to implementation.

Another benefit of strict LHS procedures is the minimization of broken architectural assumptions; when one does surface on the RHS, `foundation` forces a mechanical demotion back to the LHS - parking the branch as `Blocked` instead of pushing forward. Taking the time to amend the *parti* or state matrix is not a needless luxury; it's a lesson from pre-LLM Agile work, where coding past flaws in the architectural model is usually incentivized over revisiting the design. I've never really been OK with that.

<figure>
  <img
    src="/images/words/foundation-for-stochastic-software-delivery/fig-3-lhs-rhs-loop.svg"
    alt="Diagram of the end-to-end foundation delivery loop from proportional Left-Hand Side discovery tracks through the Ready gate into Right-Hand Side execution, clean-room audit, and Mechanical Demotion feedback."
    width="960"
    height="520"
    loading="lazy"
  />
  <figcaption>
    Figure 3: Proportional Left-Hand Side intake feeding bounded Right-Hand Side execution, with Mechanical Demotion returning broken runtime assumptions to design. Track matrices live in <a href="/words/lhs-software-foundry-planning/">Left-Hand Side Planning in the Software Foundry</a>.
  </figcaption>
</figure>

## 4. The Ready Gate: Small Batches and Automatic Risk Floors

To me, if the LHS has a distinct strategic character, then the RHS brings the tactical nous. Bridging those two sides is the core of good operations. With that ethos in place, I made some arguably conservative choices: small batches, automated risk floors, and Kanban-style project management.

Capping non-Epic issues at 4 checkable MVP items buys four practical wins:

- Human operators naturally track concepts in threes.
- Work settles into a repeatable cadence of 3 implementation slices + 1 dedicated test/verification step before review.
- Four items leave slight breathing room for the model while forcing anything larger to decompose into an Epic + sub-issues.
- Tightly bounded issues yield tightly bounded diffs, conserving review context and compute quota.

Implementing automatic risk floors carries some added nuance: alert fatigue is a real consequence of broad triggers and false-positive escalations. Sure, a little extra safety feels fine at first, but it becomes a drag on low-risk leaf projects. This is an area I am continuing to evaluate, but as of right now, the following will automatically enforce a `High` complexity floor (4-part issue spec + Tier-2 clean-room audit):

- Security issues.
- High-priority issues (`P0`/`P1`).
- Issues where CI paths are to be changed.
- Issues where repo-scoped guarded paths are to be changed (e.g. a `foundation` change to `fsm/` triggers escalation, whereas a game actor's `fsm/` does not).

Finally, I don't think there is anything too exotic with a Kanban-style board for silo-wide project tracking; the concept should be familiar to most readers. However, without team headcount - or the standups, refinement meetings, and peer check-ins that enforce board hygiene socially - I replaced those ceremonies with [deterministic tracker commands](/words/rhs-gating-from-plan-to-work-items/).

<details class="pt-card-disclosure">
  <summary><span>Aside: Live silo Kanban boards (<code>kidthales</code> &amp; <code>Agogpixel</code> Master Trackers)</span></summary>
  <figure>
    <img
      src="/images/words/foundation-for-stochastic-software-delivery/aside-1-kidthales-board.webp"
      alt="Screenshot of the kidthales Master Tracker Active Sprint Kanban board showing Ready, In Progress, In Review, and In QA columns across foundation, kidthales-projects, worldwright, and kidthales.github.io."
      width="1444"
      height="584"
      loading="lazy"
      decoding="async"
    />
    <figcaption>
      <em>kidthales Master Tracker</em> active sprint view across Ready, In Progress, In Review, and In QA.
    </figcaption>
  </figure>
  <figure>
    <img
      src="/images/words/foundation-for-stochastic-software-delivery/aside-2-agogpixel-board.webp"
      alt="Screenshot of the Agogpixel Studio Master Tracker Active Sprint Kanban board showing dank-delver art and tileset issues progressing from Ready into In Progress."
      width="1444"
      height="714"
      loading="lazy"
      decoding="async"
    />
    <figcaption>
      <em>Agogpixel Studio Master Tracker</em> active sprint view using the same lifecycle states across game-production repositories.
    </figcaption>
  </figure>
</details>

## 5. Right-Hand Side: Separation of Powers and Clean-Room Audits

Some of us have felt this sting: coming off a dopamine hit from completing some vibe-coded feature only to discover it carries an overhead of real bugs, edge cases, and remediation items. The more often I performed ad-hoc audits on completed work (aided with Pool B `Opus` and `Sonnet` models, and later Pool A `Carbon` and `Neon` models), the more often I uncovered shortcomings. I codified this process as an **Absolute Authoring Boundary** with the following procedure:

1. Bundle the finished work diff and halt the author.
2. Pass the bundle to an isolated clean-room auditor - zero shared chat bias and an `Author != Reviewer` rank/effort pairing (e.g. a `Helium` author can't be clean-room-audited by a `Helium` reviewer).
3. The auditor runs counterfactual falsification probes, specification checks, and negative-test audits, returning `PASS`, `REVISE`, or `BLOCK` alongside a report of `BLOCKING`, `WARNING`, and `NIT` findings.
4. On `REVISE`, remediation commits on the authoring branch trigger a fresh bundle-and-audit pass on the new SHA. Only after a `PASS` verdict - paired with a 3-Part QA Hand-Off Brief (what changed, manual verification runbook, and ambiguous checkpoints) - does the human operator approve merging into trunk.

You may ask, "What about swarms?" I don't care for them - they are antithetical to my discoveries up to this point. A 10-agent swarm, thrown at a project or repo, breaks single-author accountability and defeats progressive verification across the 1..4 atomic checkpoints (issue MVPs designed to catch drift early and often). Auditing a tangled post-swarm diff isn't leverage but an exercise in token burn. Another disadvantage of swarms, or really any fire-and-forget approach, is a lack of testing rigor and repeatability.

My path to a local-CI-first approach to testing was born out of a real cloud CI limitation: private GitHub repositories deplete Actions minutes quickly and remote CI outages stall delivery. Designing project tests to run locally first, and then embedding them in remote CI runners second, makes it easy to route around soft-block situations when the cloud CI is not available. The drawback to local CI and testing is that agents will still be flaky about how and when they run tests, how they conflate different test suites, and how they will blatantly massage checks and report success.

The solution I landed on was to run the full local CI suite in an isolated process; the isolated process requires a clean worktree (no stray, untracked LLM-generated files) and will provide a SHA-bound receipt of the full test gate transcript. This ultimately prevents local rubber-stamping of self-authored work, drives the agent towards a grounded state ready for review handoff, and decouples daily velocity from private-repo CI minute consumption.

A natural spin-off of the clean-room audit pattern emerged in [ResumAI](https://github.com/kidthales/resumai): if code is a language tying facts to rules to reach a working solution, then a resume is natural language tying career facts to role requirements to produce an honest hiring signal. Clean-room fact-checkers and job-alignment critics slot straight into that spine, enforcing strict Fact-over-Keyword precedence - no invented skills, experiences, or metrics just to appease a list of job-description keywords.

<figure>
  <img
    src="/images/words/foundation-for-stochastic-software-delivery/fig-4-clean-room-separation.svg"
    alt="Diagram of Right-Hand Side separation of powers showing single-author branch checkpoints, the Absolute Authoring Boundary, isolated clean-room auditor falsification, SHA-bound local CI receipts, and human trunk approval."
    width="960"
    height="540"
    loading="lazy"
  />
  <figcaption>
    Figure 4: Separation of duties across authoring, SHA-bound local CI attestation, isolated clean-room falsification, and operator trunk sign-off. Contract details live in <a href="/words/rhs-implementation-audits-and-ci-receipts/">Right-Hand Side Execution: Gates, Clean-Room Audits, and CI Receipts</a>.
  </figcaption>
</figure>

> `ResumAI` is an example of a **domain isomorphism** - adapting the same left-to-right syllogistic spine used in clean-room code reviews. I would advise going no further than this when designing auditing or review systems. Tribunals or debate clubs, all attended by LLMs, are no better than expensive, token-financed cosplay.

## 6. Honest Reckoning: What Shipped and Where It Hurts

What I've attempted to describe in this essay is how I manage radically different shipped artifacts across ~20 active repositories spanning `kidthales` and [Agogpixel](https://agogpixel.com/), all with LLM support. To reiterate some examples:

- **`foundation` (`v0.24.0`)**: Hexagonal Go governance kernel, MCP toolchain, pre-tool guardrails, and local SQLite compute ledger (`800+` tracked items).
- **[Escape from Cygnus X-1](https://agogpixel.itch.io/escape-from-cygnus-x-1)** (via Agogpixel): Playable in-browser HTML5 2D action demo built in Action Game Maker / Godot 4.7 with `agm-engine-kit`.
- **[Picotol](https://github.com/kidthales/picotol) & [`kidthales.com`](https://github.com/kidthales/kidthales.github.io)**: Color-accessible CSS framework powering a zero-JS static digital garden with strict byte budgets and immutable errata gates.
- **[ResumAI](https://github.com/kidthales/resumai)**: Local-first career vault and clean-room dual-critic tailoring pipeline.

I've seen a real jump in velocity from ideation to shipping, alongside three very human costs:

- **Review fatigue & decomposition drag**: Reading clean-room audit packets, verifying 3-part QA briefs, and slicing multi-part features cleanly into `<= 4`-item work orders taxes human attention.
- **Guarding against drift inside LHS itself**: Keeping open-ended discovery and design interviews anchored before they compile to `Ready` takes active steering.
- **The real human concurrency ceiling (`2` sustainable, `3` burst max)**: Agentic tooling does not grant infinite human parallelism. Context-switching across *unrelated* projects tops out at **3 concurrent issues in short bursts**, and **2 concurrent unrelated streams sustainably** before operator fatigue degrades judgment.

With 2026 closing out, I think I am finding a balance. As upstream models keep churning, encoding my operational standards into the harness that surrounds them is a bet that is beginning to pay off. Compared to some other LLM aficionados out there, it may not result in the fastest turnaround times or rival some fantastical 1-prompt perfection, but it will get work done consistently, accurately, and faster than I could alone.

## Addendum: Authorship and Compute Ledger

Cut-and-thrust prose is my own. Gemini Carbon (medium effort) was used for Socratic outline extraction, skeptical copy-editing, and SVG/WebP asset tooling. Gemini Helium (medium effort) was used for worktree operations, byte-budget adherence, and local CI runs. The following compute-ledger snapshot from `foundation` captures `#555` prior to its isolated clean-room audit (freezing the committed SHA before review):

| Role / Phase | Model Tier | Turns | Input (Uncached) | Cache Read | Output / Thinking | Cache Hit | API-Rate Equiv. |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| LHS Planning, Editorial & Asset Tooling | `carbon-medium` | 318 | 1,496,963 | 21,688,861 | 207,911 | 93.5% | $11.24 |
| RHS Worktree, Budget & CI Gates | `helium-medium` | 53 | 105,415 | 732,311 | 6,297 | 87.4% | $0.10 |
| **Total (Pre-Audit Snapshot)** | `-` | **371** | **1,602,378** | **22,421,172** | **214,208** | **93.3%** | **$11.35** |
