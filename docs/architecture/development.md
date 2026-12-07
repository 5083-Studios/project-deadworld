# Development, context and verification standard

Status: Accepted — 2026-12-04. Requirements: R-01–R-03, R-11–R-13. This standard supplements rather than replaces current AGENTS.md.

## Bounded development

No task may request implementation of an entire unspecified system. First define the smallest meaningful behavior and its observable acceptance criteria. Use separate tasks for new public contracts, implementation and cross-system integration where appropriate. A task should be independently reviewable and leave the product in a coherent state. Scope may include the minimum tests needed to verify the change. Significant architectural refactors or shared contract changes require explicit approval; internal contract-preserving improvements may proceed within the authorized task scope.

Every implementation task records:

```markdown
# Task: <one observable outcome>
Status: Proposed | Approved | In progress | Verified
Requirement / decision references:
Current behavior and desired behavior:
In scope (files/modules and contracts):
Out of scope:
Inputs, outputs, units, state owner and invariants:
Expected failure behavior:
Acceptance checks (including regression / affected consumers):
Context manifest (paths, relevant sections, estimated tokens):
Performance or hardware checks, if applicable:
Review result and unresolved limitations:
```

## Context budget

100,000 tokens is a hard architectural accessibility requirement, not an execution cap: each reasonably scoped task MUST be achievable by a model with a 100,000-token context window, without previous chats or compaction. For this reference execution path, target ≤60,000 initial tokens (instructions, task, docs, relevant code, direct contracts, tests and retrieved excerpts), reserving 40,000 for reasoning, edits, tool results and verification. Models with larger actual windows MAY use their additional capacity for optional context or verification; no required dependency or step may rely on it. Measure or conservatively estimate the minimum complete execution path and actual usage separately, including cumulative tool output; use the target tokenizer when available and state the method. Do not claim compliance without evidence. If the required path exceeds the architectural budget, split the task, narrow retrieval or improve contract boundaries; optional extra context is not itself architectural debt.

If the model's actual remaining context is known and falls below 5,000 tokens, or the context limit is reached and communication is still possible, explicitly alert the project owner in the current interaction (not just an issue or log). Report the known remaining capacity, task status, and safe continuation/checkpoint; stop expanding context and avoid incomplete or unverified changes. If capacity is unknown, say so rather than inventing a value. This warning concerns the particular model's actual context window, independently of the 100,000-token architectural accessibility requirement.

Keep root instructions concise. Global docs contain only global invariants. Each system spec links authoritative dependencies, explains its own behavior and provides minimal complete reading paths for common tasks. Dependency contracts should suffice without dependency internals. Avoid giant omnibus specs, central registries requiring all feature knowledge, and duplicated rules. Update indexes when adding docs. Context growth as unrelated systems accumulate is architectural debt.

## System specification template

```markdown
# <System name>
Status and requirement/ADR references:
Purpose / non-goals:
Owned state and identities:
Public operations (inputs, outputs, units, errors, mutation):
Direct dependencies and contract links:
Events emitted/consumed, order and failure semantics:
Lifecycle (materialize, activate, update, deactivate, restore):
Time and deferred model (if applicable):
Persistence and compatibility expectations:
Invariants, performance limits, diagnostics:
Acceptance cases and test locations:
Task reading paths / known gaps:
```

Omit sections explicitly marked not applicable. Define only contracts necessary for current consumers, and extend through review rather than predicting every feature.

## Testing and diagnostics

Prefer pure-rule unit tests with explicit time, inputs and random seed when relevant. Add integration checks for cross-owner transfers, activation, failure recovery, save import/export and input equivalence when introduced. Use deterministic fixtures and boundary/failure cases rather than full-world data. Enforce dependency cycles/private import rules with an appropriate automated check once modules exist. Run current HTTP browser smoke checks, both rendering paths for shared rendering changes, and actual headset tests for XR-sensitive changes; record not-tested hardware rather than claiming parity. No test runner is selected yet; choose the smallest practical tool for the first approved test task.

Debug mode may inspect, teleport, adjust time, spawn items, change weather and disable selected simulation systems through explicit debug operations. It must be distinguishable from production, not alter normal state contracts silently, and be controllable in future server authority. Diagnostic output SHOULD expose per-system time cost, activation/deactivation counts, memory, queue size and failure reason; introduce each metric with a concrete workload.

## Shared performance profiling

Runtime owns shared performance profiling and observability for desktop and XR. Domain owners MUST use the approved shared instrumentation contract for cross-system metrics, own instrumentation and optimization within their boundaries, and coordinate with Runtime rather than create competing shared profilers. UI owns any diagnostic interface presentation. Extend [existing XR diagnostics](../systems/xr-performance.md) where applicable; avoid duplicating measurement paths.

Profiling MUST be explicitly opt-in, independent of the debug HUD, with negligible disabled-path overhead and no changes to gameplay, rendering defaults or scheduling semantics. Collection MUST use bounded samples and nonblocking reporting, release session resources, and avoid synchronous GPU waits. Define metric units, sampling windows and measurement limitations; unsupported or invalid measurements MUST be reported as unavailable, not zero. Distinguish application frame intervals, synchronous CPU cost, GPU timing where supported and compositor-presented frames. Verify disabled behavior and overhead, collection limits and cleanup; use reproducible workloads and report hardware and settings rather than infer a bottleneck from subjective observations alone.

This ownership clarification does not approve a particular profiling design. New shared mechanisms and significant contract changes require a proposed ADR and owner approval under F-08; document the approved interface and acceptance criteria before cross-domain implementation.

## VR performance

Follow the [VR performance budgets and acceptance gates](performance.md) for all performance-sensitive tasks. Prioritize stable frame time, comfort and bounded memory. Frame budget is 1000 / measured refresh rate in milliseconds (e.g. 72 Hz ≈ 13.9 ms, 90 Hz ≈ 11.1 ms), not all available to game simulation. Measure CPU/GPU/frame pacing, dropped frames, peaks during activation, memory growth, thermal/long-session behavior on Quest 2 and 3. Use the initial reference targets in the budget and revise them only with evidence and architecture review. Budget work by system, reserve time for tracking/rendering and use bounded queues; never hide overload by silently skipping required state changes. Where necessary, stage loading or reduce validated visual/simulation fidelity. Do not assume worker threads or GPU acceleration until profiling demonstrates benefit. Test repeated XR entry/exit and tracking loss, no unpaused production HUD, and desktop debug access. Current Canvas fallback is a prototype preview, not a commitment to full parity for all future 3D features; any change of support requires a decision.

## Review gates

Each change states affected requirements, contracts, tests, context estimate, risks and what was not verified. Acceptance requires unchanged out-of-scope behavior, no unauthorized architecture changes and a documented verification result. Record significant decisions in ADRs as Proposed until explicitly accepted; supersede rather than rewrite accepted decisions. Add enforcement incrementally when concrete violations justify automation.
