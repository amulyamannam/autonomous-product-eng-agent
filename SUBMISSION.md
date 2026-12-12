# Submission guide

## Start and demonstrate

1. Install Node.js 22.5 or newer.
2. In this folder, run `npm.cmd start` and open http://127.0.0.1:4173.
3. Sign in with a demo account listed in README.md. The shared demo password is `Demo-Resolve-2026!`.
4. Open each scenario card. Use separate browser sessions/accounts to demonstrate requester, Product, Engineering, and Compliance authorization.
5. Use the Knowledge Base and Evaluation pages, then run `npm.cmd test` and `npm.cmd run eval` in PowerShell.

The SQLite database is created in `data/` at runtime and is excluded from source control. Set `DB_PATH` to select another database. Set `DEMO_PASSWORD` before the first server start to choose another seed-account password. Keep credentials private.

## Requirement mapping

| Assignment area | Implemented demonstration | Limits |
|---|---|---|
| Ambiguous bug intake | REQ-284, persistent clarification history, fixture diagnostics | Evidence is curated, not live logs |
| Product discovery / PRD | REQ-283, heuristic/model follow-ups, server-generated draft endpoint | Draft output remains a proposal; no external product owner integration |
| Incorrect classification | REQ-281, quiet-hours fixture, configuration classification | No real policy engine is connected |
| Conflicting requirements | REQ-278, retained source statements, approval records, guarded resolution endpoint | UI does not provide a complete multi-party approval inbox |
| Failed autonomous resolution | REQ-276, deterministic duplicate-send regression reproduction, audit events | Mock operation, not an actual repository test |
| Authentication and roles | SQLite password hashes, server sessions, CSRF checks, server route role gates | Demo accounts are local; no email verification or password reset |
| Persistence and audit | SQLite cases, messages, knowledge, tickets, approvals, events | Single-machine local database |
| AI integration | Optional OpenAI-compatible chat endpoint with explicit fallback | Live provider path requires a key and separate verification |
| Automated checks | `npm.cmd test`, `npm.cmd run eval` | Evaluation suite is not broad model-quality or browser coverage |

## Human-owned submission items

- Record `docs/demo-script.md` as a screen-capture video if the instructor requires a video deliverable.
- If Git history is required, initialize or push this folder under the student's own account and identity. No repository history was supplied.
- Supply an AI API key only if a live-model demonstration is required. The project works in its rules fallback without one.

Do not describe fixture evidence, fallback output, or mocked tests as live integrations.
