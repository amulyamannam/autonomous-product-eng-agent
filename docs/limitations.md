# Known limitations

- The fallback classifier and question selection are deterministic lexical heuristics. They are inspectable and testable, but they do not establish general AI reasoning quality.
- The optional AI provider path is OpenAI-compatible, has no tool access, and is unverified without a configured API key. A failed or malformed response falls back to local rules.
- All scenario evidence, policy findings, ledger totals, and regression traces are local fixtures. There is no source-code repository, live database integration, company knowledge connector, or external ticketing integration.
- The failed retry regression intentionally models a duplicate send. It is a sandbox simulation, not execution against a real payment provider.
- Registration creates requester accounts only. There is no email verification, password reset, multi-tenant isolation, or administrator interface. Demo roles are pre-seeded for evaluation.
- The app is intended for a single local operator and SQLite database, not production deployment. Rate limiting is in-memory and resets on restart.
- The browser contains scenario presentation and local display state; the API is the persistence and authorization boundary. Not every existing page has a full server-backed workflow.
- No full browser automation suite or formal penetration test has been performed.
