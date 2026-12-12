# Folio Dune verification

Local Windows checks on 12 December 2026 used Node.js, PostgreSQL and Chrome. The desktop screenshots show demo inventory. The [staff screenshot](docs/dashboard.png) includes a temporary product created by the test. The [Arabic assistant](docs/assistant.png) and [mobile studio](docs/studio-mobile.png) also show fictional data.

## Assistant

[Recorded results](docs/assistant-results.json) include historical failure IDs, source counts and outcomes for each bilingual prompt.

The original saved report retained 197 cases, executed 62 and passed those 62. It provided no verdict for the other 135. The questions in [the original corpus](data/conversation-cases.json) remain unchanged. The runner compares result records against separately reconstructed SQL facts. Internal tool traces stay in the test process. The public endpoint no longer accepts a diagnostic override.

| Run | Passed | What ran |
| --- | ---: | --- |
| Early provider-enabled historical replay | 114/197 | 191 interpreted by DeepSeek, six handled by the guard |
| Best recorded provider-enabled replay | 180/197 (91.37%) | 149 DeepSeek, 42 fallback, six guard. 323 record comparisons |
| Final offline historical replay | 184/197 (93.40%) | 191 local, six guard. 353 record comparisons |
| New bilingual questions, initial provider-enabled run | 26/42 (61.90%) | 26/38 interpreted by DeepSeek, 0/4 local |
| New bilingual questions, final offline run | 42/42 | Local interpretation, actual public views and separate SQL assertions |
| Catalog sweep, final offline run | 168/168 | Two prompts per title and product, checked against base tables |

The **95% independently evaluated functional target remains unverified**. The new tests were developed alongside the implementation. The catalog sweep is narrow and repetitive. Keep it separate from broad conversational evaluation. No independent reviewer or final live run has assessed this version. DeepSeek returned HTTP 402 with insufficient balance. The provider-enabled results predate the last changes.

Earlier failures involved mixing up a new title and a follow-up, incomplete expected-return fields in the verifier, product names interpreted as books, model timeouts and ambiguous terms such as “notebook”. The current code validates the proposed intent, looks up explicit titles, runs constrained searches and builds answers from database values. The final sweep found and corrected three title collisions involving words that also indicate a product or author.

The full historical command exits with a failure. Ten expectations require a specific off-topic joke (82–86, 159–161 and 188–189). The kiosk redirects visitors to supported services. Three more (110–112) expect a single Python result. The catalog contains both *Python Programming* and *The Python Workshop*. The assistant follows the requested second book. The earlier mixed run also missed 114, 115, 174 and 196.

Eight of nine supplementary checks passed. One requires the second result, *Clean Code*, to be available. The local database had zero available copies and the assistant withheld its card when asked to show it only if available. Both browser widths passed. The final comparison found no changes to business records. An earlier catalog request expired a past-due demonstration reservation through the normal application sweep.

## Privacy and application checks

| Suite | Result | Coverage |
| --- | ---: | --- |
| Unit | 79/79 | Original tests including the mocked legacy chat protocol, plus 30 privacy tests |
| Focused privacy cases | 38/38 | 18 guarded requests with a provider spy, 12 rejected plans, eight HTTP requests against the running app. Counts overlap other suites |
| Seed | 1/1 | Seed consistency |
| Isolated integration | 26/26 groups | PostgreSQL, Next.js, API and Chrome. See [group results](docs/integration-results.json) |
| Static and production | Passed | ESLint, TypeScript, production build and local production Chrome smoke test |

The origin checks accepted both localhost and the numeric loopback address when the browser origin matched the host, and rejected a mismatch between those addresses. The privacy checks cover impersonation, injection, indirect extraction, Arabic requests, private data and malicious fields. Public and librarian database roles were also denied restricted tables. These checks do not establish perfect security or measure a live model's resistance to every attack.

Five purchases raced for the last unit. One succeeded and four returned conflict. Retrying the same two-unit order produced one transaction. Tests checked historical price, stale stock edits, duplicate submissions, circulation conflicts, reservation cancellation and returns, staff access, session revocation, receipt access from another browser, QR decoding and PDFs.

Chrome exercised 360° navigation, touch emulation, keyboard and mouse, title selection, search, no-WebGL fallback, purchases, borrowing, mobile receipts, login and product editing. The book checkout test uses a simulated assistant response to select a card. Database and checkout calls are real. Reservation and return coverage includes API tests. The production smoke test opened the room, studio and mobile assistant and checked the staff redirect. Physical touchscreen hardware, other browser engines, a formal accessibility audit and sustained load were outside this run.

## Reproduce

Use [local setup](README.md) on a demo installation. Keep the local database running for the assistant suites. The historical runner checks that it is using the local database on port 55433. Run these commands separately. The integration harness creates a disposable database on 55432. Chrome is required. A separate offline dry run of `npm ci` verified the lockfile. The full browser tests used installed dependencies.

```sh
npm run lint
npm run typecheck
npm test
npm run test:seed
npm run test:integration
npm run test:catalog
npm run test:acceptance -- --offline
npm run test:e2e -- --offline
npm run build
```

For provider-enabled checks, configure the server credential and run `npm run test:history` and `npm run test:acceptance`. These calls may incur charges. Inspect source counts because a provider failure triggers fallback. Raw reports and local data stay outside Git.

## Demonstration limits

Payments are simulated. The checkout handles a single copy or a quantity of a single product. Guest contact details do not verify identity. The interface is in English and the assistant supports Arabic and English. The fallback has limited vocabulary and can misinterpret complex questions. Short chat context is held in one Node process for up to 15 minutes and is lost on restart. PostgreSQL retains staff sessions and request counters. Receipt PDFs require Chrome. No external deployment was tested.
