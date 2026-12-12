# QA Report — Resolve AI Workbench

Audit date: 2026-12-12  
Scope: current local project after implementation updates. Findings are based on source inspection, Node tests, deterministic evaluations, and HTTP integration checks. No browser automation, live model, external integration, or production test was performed.

## 1. Architecture

- **Frontend:** static HTML/CSS and vanilla JavaScript (`index.html`, `app.js`). Scenario pages render curated fixtures. Authentication gate talks to the local API; case creation, conversation turns, case actions, and saved-case loading use server routes.
- **Backend:** Node HTTP server (`server.js`) serves an allowlist of public files and JSON API routes. It applies security headers, body-size limits, input checks, session/CSRF validation, rate limits for login/register, and role checks for protected actions.
- **Persistence:** built-in `node:sqlite` database (`db.js`) stores password hashes, sessions, cases, messages, knowledge, approvals, tickets, and audit events. Runtime database files under `data/` are ignored by Git.
- **Decision logic:** `agent.js` is a deterministic heuristic classifier, follow-up selector, PRD draft builder, and deny-by-default action policy.
- **Optional AI:** `ai.js` can call an OpenAI-compatible chat endpoint if configured. It has no tool execution. Without credentials, it explicitly uses rules fallback; model errors also fall back.
- **Tools:** `sandbox-tools.js` reads scenario fixtures and reproduces one mock duplicate-send retry failure. No repository or production system is connected.

## 2. Commands and verifiable results

| Command | Result |
|---|---|
| `node --check app.js` | PASS |
| `node --check server.js` | PASS |
| `node --check db.js` | PASS |
| `npm.cmd test` | PASS: 7 tests, 0 failures (6 unit checks and one HTTP integration test) |
| `npm.cmd run eval` | PASS: 19/19 deterministic policy checks |

The test suite covers low-signal classification, context-aware follow-up, missing PRD outcome evidence, deny-by-default authorization, model response parsing, the mock retry failure, and HTTP login/CSRF/role/persistence/logout behavior. This is not broad browser, live-model, or penetration coverage.

## 3. Test case results

| ID | Feature / condition | Expected | Actual | Status | Notes |
|---|---|---|---|---|---|
| T-01 | Empty-signal text `hello` | Remain unclassified | `needs_info` | PASS | Unit test |
| T-02 | All five discovery fields already present | Stop generic follow-up | Returns `null` | PASS | Unit test |
| T-03 | PRD without metric/user evidence | Mark unknowns and criteria | Open outcome evidence; criteria present | PASS | Unit test |
| T-04 | Unknown or production action | Deny | Denied | PASS | Unit test |
| T-05 | Valid/invalid model JSON | Parse valid; reject invalid | Valid parsed; invalid throws | PASS | Does not call an external model |
| T-06 | REQ-276 mocked ambiguous retry | Reproduce duplicate send | 2 sends where 1 expected; failed result retained | PASS | PASS means simulator reproduced its expected failure, not that the proposed fix works |
| T-07 | Requester login and session | Authenticate | HTTP 200; session cookie issued | PASS | Isolated test database |
| T-08 | Mutating API call without CSRF | Reject | HTTP 403 | PASS | HTTP integration |
| T-09 | Requester attempts Engineering test action | Reject | HTTP 403 | PASS | HTTP integration |
| T-10 | Create case then list cases | Persist and return record | Created record found on list | PASS | HTTP integration |
| T-11 | Logout then reuse session | Reject | HTTP 200 logout, then HTTP 401 | PASS | HTTP integration |
| T-12 | Five scenario modal workflows in a real browser | Open, render and complete correctly | Modal visibility bug was fixed in source; no browser automation run | NOT TESTED | Must be manually demonstrated |
| T-13 | Live AI provider quality and timeout | Correct contextual response/fallback | No credentials/provider call used | NOT TESTED | Optional `AI_API_KEY` required |
| T-14 | Full registration, approval lifecycle, ticket UI, restart persistence | Work end to end | Routes/data structures exist; not covered comprehensively | NOT TESTED | More integration/browser tests needed |
| T-15 | Network outage, DB failure, concurrent users, XSS/penetration suite | Safe recovery/isolation | Static review only; no fault injection or formal penetration test | NOT TESTED | No broad concurrency or browser coverage |

## 4. Assignment requirement assessment

| Requirement area | Assessment | Evidence / limit |
|---|---|---|
| User registration, login, logout | PARTIAL | Local registration/login/logout API and login UI exist; integration test covers login/logout, not full registration UX. No verification/reset flow. |
| Authentication and authorization | PARTIAL | Server sessions, CSRF, and route role checks are implemented; only key HTTP checks executed. |
| Database CRUD and persistence | PARTIAL | SQLite-backed API tables and case creation/list test. Restart and full CRUD coverage not run. |
| Conversation history and memory | PARTIAL | Messages persist through API and saved cases reload; long-term cross-case memory is not implemented. |
| Adaptive clarification | PARTIAL | Heuristic context-aware follow-up and optional provider call. Rules are not general reasoning; live provider untested. |
| Classification and revision | PARTIAL | Deterministic classes, duplicate hints, and fixture evidence reclassification. No varied model benchmark. |
| Bug investigation | PARTIAL | Read-only scenario evidence fixtures, not actual diagnostics or repository analysis. |
| PRD, criteria, metrics | PARTIAL | Draft generation exists, but generated criteria are heuristic and require human review. |
| Stakeholder approval/conflict | PARTIAL | Persistent approval and decision endpoints with role/self-approval gates. Complete approval inbox/UI and end-to-end test remain missing. |
| Tickets/follow-up | PARTIAL | Local ticket creation API and storage, no external ticketing integration or complete UI. |
| Audit history | PARTIAL | Local case events persisted; broader audit review UI and tamper resistance absent. |
| Failure recovery/escalation | PARTIAL | Mock failed retry and rollback/escalation records. Not a real code change/test loop. |
| Security | PARTIAL | Password hashing, session tokens, CSRF, input bounds, route allowlist, output escaping patterns, and headers present. No formal security test. |

## 5. Mandatory scenarios

| Scenario | Result | Evidence and remaining gap |
|---|---|---|
| 1. Ambiguous dashboard bug | PARTIAL | Fixture demonstrates discrepancy, stale cache interpretation, and read-only next action. Does not query a real dashboard or independently validate evidence. |
| 2. Agent productivity requirement | PARTIAL | Follow-up and PRD draft include missing users/metrics/constraints. No stakeholder interviews or real product metrics. |
| 3. Calls blocked after 7 PM | PARTIAL | Rule starts as a bug and fixture reclassifies to configuration/policy. No real compliance system. |
| 4. Conflicting requirements | PARTIAL | Conflicting source statements preserved; API requires approval to resolve. No full stakeholder approval UI or end-to-end conflict test. |
| 5. Failed autonomous fix | PARTIAL | Simulator reproduces duplicate sends and can record failure/rollback. It does not modify source code, rerun repository tests, or autonomously recover a patch. |

## 6. Edge cases and negative testing

- Empty/whitespace request rejection and client-side length limits exist; only unit/API subsets exercised.
- Server bounds JSON body size and field lengths, validates JSON and content type, checks CSRF, and denies roles. A subset is covered by HTTP tests.
- Malformed URL parsing and mismatched CSRF token length are guarded in source; not individually exercised by tests.
- Database outage, AI timeout, malformed live response, duplicate concurrent submissions, expired session, concurrent conversations, and interrupted network behavior remain untested. Model JSON parsing was unit-tested; live timeout fallback was not.

## 7. Security findings

- **Addressed:** client role selection no longer grants authority; API checks server session role. Session cookies are HttpOnly and SameSite Strict. Mutations check same-origin and CSRF. Passwords use `scrypt`; session tokens are random and stored hashed. Public static serving is allowlisted. Production writes are denied by policy.
- **Residual:** local demo accounts use a documented shared password. Registration has no verification or reset. Rate limits are process memory and reset on restart. There is no multi-tenant isolation. No CSP/XSS fuzzing, dependency audit, formal threat model, or penetration test was run. The AI provider path sends request text to the configured provider if enabled.

## 8. Fixed during this pass

- Fixed scenario modal backdrop visibility.
- Added whitespace-only and length validation for new requests.
- Added persistent SQLite-backed API, hashed accounts, sessions, CSRF validation, role gates, approval records, audit events, and local tickets.
- Added login/registration gate and server-backed new request, conversation turn, case loading, and action calls.
- Added optional model provider with bounded output parsing and transparent fallback.
- Added sandbox-only diagnostic and retry simulator.
- Corrected three stale rule-evaluation expectations/behaviors; suite now reports 19/19.
- Added `npm test`, integration checks, setup/limitations documentation, and this report.

## 9. Readiness

**Status: suitable as a local assignment demonstration, not fully compliant with every requested production-like behavior.** The local app starts without external dependencies, provides role-scoped demo accounts, persists key API workflows, and has passing deterministic/API checks. The biggest assignment gaps are the absence of real connected integrations and repository modification, an incomplete approval/ticket UI, no comprehensive browser/end-to-end coverage, and an unverified live AI path. An instructor requiring genuine autonomous code fixes or real company integrations would not consider those requirements satisfied.

The project contains no measured coverage percentage. No test claims above extend beyond the listed commands and cases.
