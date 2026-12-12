# 3-minute demonstration storyboard

This storyboard is intended for a short screen recording. Each action refers to the local application started with `npm start`.

1. **0:00–0:20 — Inbox.** Point out the triage queue, the sandbox badge, and the five assignment scenarios. State that all displayed records are local fixtures.
2. **0:20–0:55 — Ambiguous dashboard bug.** Open scenario 1. Answer with the date and finance export comparison. Run read-only diagnostics. Explain why matching ledger/export totals plus an older dashboard snapshot suggests freshness, and refresh only the sandbox read model.
3. **0:55–1:25 — Product discovery.** Open scenario 2. Identify the affected agents and desired outcome. Generate and download the PRD draft. Call out proposed criteria, baseline questions, dependencies, and pending approval.
4. **1:25–1:50 — Reclassification.** Open scenario 3. Run policy diagnostics. Show the provisional bug becoming a configuration/compliance issue; request Compliance review without changing the rule.
5. **1:50–2:15 — Conflict and knowledge.** Open scenario 4 and review both retention statements. Switch to Compliance to show the role gate, record the decision as pending, then open Knowledge Base and inspect KB-004. Emphasize that neither source was overwritten.
6. **2:15–2:45 — Failed fix.** Open scenario 5. Switch to Engineering, run regression checks, observe the duplicate-reminder failure, discard the sandbox patch, and download the case brief with the trace.
7. **2:45–3:00 — Close.** Open Evaluations to show the 17 deterministic checks, then run `npm run eval`. Explain that it checks the policy baseline; the app is a sandbox, not a connected LLM or production agent.

Capture this sequence with a screen recorder of choice; this repository does not include a recorded video file.
