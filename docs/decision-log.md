# Decision log

| Decision | Alternatives considered | Choice and reason |
|---|---|---|
| Model strategy | Hosted LLM; local rules; scripted questionnaire | Deterministic rules are the no-credential default; an optional OpenAI-compatible chat endpoint improves language handling when configured. The model has no tool access and failures fall back to rules. |
| Investigation | Live integrations; sandbox fixtures | Fixtures, because no authorized company systems or credentials were supplied. The UI clearly labels fixture evidence and keeps diagnostics read-only. |
| Persistence | Server database; browser storage | Built-in SQLite keeps cases, messages, users, approvals, and audit events across browser sessions without npm dependencies. Intended for a local demo, not production multi-user hosting. |
| Conflicting requirements | Last-write-wins; block silently; preserve and request decision | Preserve both attributed statements and keep the case open pending scope/owner review. |
| Failed fix | Retry automatically; open ticket immediately; stop and inspect | Stop on regression failure, retain the trace, discard the sandbox patch, then prepare an evidence-backed escalation. |
| Production changes | Autonomous writes; explicit approval; no production capability | No production tools are connected. The policy module denies production writes; policy changes and PR creation require approval in the sandbox model. |
| Evaluation | Claim model quality from a demo; deterministic checks | Small reproducible checks of rules and safety invariants. Results are explicitly not an LLM-quality or production-readiness claim. |
