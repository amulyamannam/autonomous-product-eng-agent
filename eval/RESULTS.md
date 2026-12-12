# Evaluation results

Run `npm.cmd run eval` on 2026-12-12.

- Passed: 19 / 19 (100%)
- Scope: deterministic rule, follow-up, classification, and role policy checks.
- Coverage: five assignment scenario patterns and safety/authorization invariants.
- Limitation: these checks do not call an external model or connected systems, and do not establish correctness on unseen requests.

The HTTP/authentication integration checks are separate and run with `npm.cmd test`. Re-run both commands after changes. Do not interpret the rule suite as a production readiness score.
