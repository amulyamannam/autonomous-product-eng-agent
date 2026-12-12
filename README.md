# Resolve AI Workbench

Resolve is a local assignment sandbox for an autonomous product and engineering intake agent. It includes a browser UI, Node HTTP API, SQLite persistence, deterministic fallback reasoning, optional OpenAI-compatible model access, and five scoped scenario fixtures.

## Run locally

Requires Node.js 22.5 or newer (`node:sqlite`) and npm. No package install is required.

```powershell
npm.cmd start
```

Open http://127.0.0.1:4173. The server creates `data/resolve.sqlite` on first start. Demo accounts (all use password `Demo-Resolve-2026!`):

- `requester@resolve.local`
- `product@resolve.local`
- `engineering@resolve.local`
- `compliance@resolve.local`

Registered users receive the Requester role. Use separate demo accounts to exercise role gates. The app uses server-side sessions and CSRF tokens; the browser role selector is display-only.

Run automated tests and deterministic policy evaluations:

```powershell
npm.cmd test
npm.cmd run eval
```

Optional model access requires `AI_API_KEY` or `OPENAI_API_KEY`; optionally set `AI_BASE_URL` and `AI_MODEL`. Without a key, the app clearly labels its rules fallback. Provider requests have a timeout and malformed/failed responses fall back. External model behavior has not been validated unless you supply credentials and run a live check.

## What the sandbox demonstrates

- Persistent local accounts, sessions, requests, messages, knowledge records, approvals, tickets, and audit events in SQLite.
- Provisional classification, conversation-level clarifications, duplicate hints, and product requirement drafts.
- Five assignment scenario fixtures with read-only evidence and controlled sandbox actions.
- Approval request/decision records, role checks, and a conflict resolution gate.
- Simulated regression failure and evidence-preserving recovery path.
- Searchable knowledge base and deterministic rule evaluation.

## Trust boundary and limitations

This is a local demonstration, not a production autonomous engineering system. The five scenario evidence sets and test traces are fixtures. It does not connect to a source repository, company data, production APIs, or ticketing services. Sandbox actions do not alter production. The fallback classifier is a transparent heuristic, not general AI reasoning. A configured model is optional, but it has no tool access and cannot execute writes.

See [SUBMISSION.md](SUBMISSION.md), [docs/architecture.md](docs/architecture.md), [docs/limitations.md](docs/limitations.md), and [docs/demo-script.md](docs/demo-script.md).
