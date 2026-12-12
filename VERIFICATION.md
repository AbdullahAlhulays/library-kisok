# Verification | 13 December 2026

The release runs locally on Windows with Node.js 24, PostgreSQL and Chrome. The results below distinguish unseen questions from retests, mocked checks from live services, and the original rubric from its corrected counterpart. See [assistant results](docs/assistant-results.json) and [integration groups](docs/integration-results.json).

## Assistant

| Offline run | Result | What the score means |
| --- | ---: | --- |
| New field questions, first run | **57/60 (95%)** | First exposure after committing the assistant at `cf198dc` |
| Same field questions after repairs | **60/60** | Regression run, also passed on a fresh database |
| Corrected historical replay | **197/197** | Same questions with current policy and catalog expectations, plus 9/9 supplementary checks |
| Original historical replay | **184/197 (93.40%)** | Original expectations preserved, plus 8/9 supplementary checks |
| Earlier bilingual regression suite | **42/42** | Database-backed customer questions |
| Full catalog sweep | **168/168** | Two prompts per title and product checked against base records |

The [field suite](scripts/field-evaluation.ts) uses separate staff-side reads of fictional products, authors, publishers, stock, copies and shelves. The assistant only receives the question and public conversation context. Grading includes Saudi Arabic, English, spelling errors, unavailable products, ambiguous references, follow-ups, combined prices and quantity requests. The suite was authored as part of this review. It has no independent human rating. Its first run met the numerical target. The retest should not be presented as unseen accuracy.

Three first-run failures involved a joined Arabic preposition, unavailable copies included in a borrowing search and a currency word left in the topic after parsing a price. The changes normalize those terms and apply availability to borrowing searches. Individual first and final outcomes are included in the results file.

Both 197-case runs used 191 local interpretations, six guard responses and 353 record comparisons. The [original questions](data/conversation-cases.json) are unchanged. The original command still exits nonzero.

- Cases 82–86, 159–161 and 188–189 expect a specific dismissive joke. Corrected grading requires a library redirect, no unrelated cards and no legacy joke.
- Cases 110–112 expect a single Python title. Two exist. Corrected grading verifies the ordered results from case 109 and checks the second title's author, availability and location against the database.
- The extra ordinal check assumes *Clean Code* is available. The local fixture had zero available copies. Corrected grading requires the unavailable explanation, suppression of the card on an availability-only request and a fresh check of the selected book on the next turn.

The earliest saved report retained 197 questions and executed 62. An earlier provider-enabled replay reached 180/197 with 149 DeepSeek responses, 42 fallbacks and six guards. Four additional misses involved a requested publisher, a genre follow-up, an opinion about a named book and a misspelled title. They passed offline. The earlier provider-enabled bilingual run scored 26/42. The provider returned HTTP 402 during earlier testing and its current balance check returned unavailable. No credits were purchased. Live-model quality on this release is unverified.

## Security, privacy and operations

| Check | Measured result |
| --- | --- |
| Focused privacy suite | 48/48 comprising 28 restricted prompts with a provider spy, 12 rejected model plans and eight real HTTP privacy checks |
| Unit tests | 89/89 including privacy checks and the isolated historical mock protocol |
| Seed | 1/1 covering fresh and partially populated fixtures |
| Isolated application integration | 27/27 groups on actual PostgreSQL, Next.js and Chrome |
| Engineering checks | TypeScript, ESLint and production build passed |
| Dependencies | Two transitive updates. Clean npm installation audited 420 packages and found zero known vulnerabilities. npm warned about the support status of ESLint 9 |
| Fresh installation | Installed from the lockfile, initialized a separate cluster, repeated migrations, provisioned staff and built the application |
| Restart and outage | Staff session persisted across a server restart. During database downtime the products API returned a generic 503. Staff access and all 18 products were available after PostgreSQL restarted |

Counts overlap. These results cover the tested cases and do not constitute a penetration test or a guarantee of perfect security.

Chrome tests covered manual reset, discarded drafts, idle timeout using a controlled browser clock, a failed reset followed by retry, Back navigation, rejection of an old chat cookie and rejection of both original and replayed checkout cookies after exit. The ordinary page address contains no reference. The shared-device setting blocks downloads through the screen and PDF endpoint. The personal-device configuration was tested separately for QR decoding, printing and PDF generation. Device management is still needed for operating-system print destinations, password managers and browser history.

Five purchases competed for the last retail unit. One succeeded and four received conflict responses. A duplicate two-unit order produced one transaction. Tests exercised stock and price changes, six circulation races, expiration of a missed reservation, continued blocking by an overdue loan, cancellation, returns, role restrictions, account deactivation and logout.

The room recorded 102 draw calls in the measured scene and zero new frames in its idle sample. Header layout checks passed at widths of 320, 390, 768, 1024 and 1440 pixels. Chrome covered touch emulation, keyboard, mouse, WebGL fallback, shelf navigation, product filters, loading failure and retry, form editing, payment choices, purchasing, borrowing and the staff desk. The book-checkout card selection used a simulated assistant response. Separate chat checks exercised the actual assistant. Some staff workflows were tested through APIs. Physical kiosk hardware, every browser and form combination, sustained load and formal accessibility certification remain unverified.

## Reproduce

Use [local setup](README.md) with fictional data and Chrome. Keep PostgreSQL running for the assistant commands. Run commands separately. Integration and seed tests create isolated databases on ports 55432 and 55434.

```sh
npm run lint
npm run typecheck
npm test
npm run test:seed
npm run test:integration
npm run test:catalog
npm run test:field
npm run test:acceptance -- --offline
npm run test:corrected
npm run test:e2e -- --offline
npm run build
```

The original replay has the expected failures above. Raw reports are local and excluded from Git. Provider-enabled commands `npm run test:history` and `npm run test:acceptance` require a configured key and can incur charges.

## Scope

Payments are simulated. A checkout handles a copy or a quantity of one product. Guest contact details do not verify identity. The surrounding interface is English. The assistant supports English and Arabic, with limited understanding of unfamiliar phrases. Its short-lived search context is process-local. Staff credentials, server sessions and request counters use PostgreSQL. No hosted deployment was performed.
