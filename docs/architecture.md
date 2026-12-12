# Architecture and design

## Request lifecycle

```text
Browser intake
    ? authenticated local API
    ? persistent SQLite case and message history
    ? deterministic classification / optional model response
    ? fixture-backed diagnostics and role-gated sandbox actions
    ? approval and audit records
```

## Components

- `index.html`, `styles.css`, `pages.css`, `role.css`: issue inbox, case room, knowledge, and evaluation screens.
- `app.js`: UI rendering and API client for authentication, case creation, conversation turns, saved cases, and sandbox actions. Scenario details remain curated fixtures.
- `server.js`: loopback Node HTTP server; static allowlist, API validation, sessions, CSRF, rate limiting, and role checks.
- `db.js`: SQLite schema and persistence for users, sessions, cases, messages, knowledge, approvals, tickets, and audit events.
- `agent.js`: deterministic classification, clarification, PRD draft, and deny-by-default action policy.
- `ai.js`: optional OpenAI-compatible chat call with timeout, output validation, and transparent rules fallback. It has no tool access.
- `sandbox-tools.js`: read-only scenario evidence and a mock retry regression simulator.
- `knowledge.js`: source-labeled example records, not company-connected documentation.
- `eval/`: deterministic assignment scenario and policy checks. `test/`: unit and HTTP integration tests.

## Trust and persistence

Passwords are hashed with `scrypt`; random session tokens are stored hashed. Mutating API calls require same-origin and CSRF checks. Roles come from the server session, never from the role display selector. Database data persists locally in `data/resolve.sqlite`. The server defaults to loopback; exposing it to a network is outside the intended demo deployment.

Scenario evidence, approvals, and regression traces demonstrate workflows with local fixtures. There are no live company systems, source repository, payment provider, or ticket system. The optional model receives conversation text at the configured provider but cannot call tools or perform writes. Without credentials, the rules fallback is used.

## Evaluation and failure behavior

The retry fixture intentionally reproduces a duplicate-send failure and records the result; this is not a code fix against a real repository. `npm.cmd test` covers selected unit and HTTP boundary checks. `npm.cmd run eval` covers deterministic policy behavior. Neither is a comprehensive browser suite, penetration test, or model quality evaluation.
