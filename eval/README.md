# AI evaluation harness

`cases.json` records the assignment scenarios and `suite.js` runs 19 deterministic checks shared by the browser view and Node CLI. Run `npm.cmd run eval`.

The harness checks provisional routing, evidence-based reclassification, adaptive information gathering, role gates, duplicate symptom versus duplicate request, and safety invariants. These are rule-level checks, not an LLM benchmark. The optional provider in `ai.js` is not exercised by this suite. The checks do not measure factual accuracy on unseen language, user satisfaction, or live tool correctness.

See [RESULTS.md](RESULTS.md) for the latest verified result. Add adversarial paraphrases and actual provider evaluations before relying on model behavior.
