# Verification | 13 December 2026

The release runs locally on Windows with Node.js 24, PostgreSQL and Chrome. Historical scores and the earlier lockfile installation and outage drill refer to the preceding release. The application regression run initializes a separate database from scratch and reapplies all migrations. The results below distinguish unseen questions from retests, mocked checks from live services, and the original rubric from its corrected counterpart. See [prior assistant results](docs/assistant-results.json) and [integration groups](docs/integration-results.json).

## Assistant

| Offline run | Result | What the score means |
| --- | ---: | --- |
| New field questions, first run | **57/60 (95%)** | First exposure after committing the assistant at `cf198dc` |
| Same field questions after repairs | **60/60** | Regression run, also passed on a fresh database |
| Corrected historical replay | **197/197** | Same questions with current policy and catalog expectations, plus 9/9 supplementary checks |
| Original historical replay | **184/197 (93.40%)** | Original expectations preserved, plus 8/9 supplementary checks |
| Earlier bilingual regression suite | **42/42** | Database-backed customer questions |
| Full catalog sweep | **818/818** | 198 book checks, 597 product checks and 23 natural shopping and follow-up cases |

The 23 new shopping checks passed 22 on first exposure. A pink ruler was incorrectly recommended because its description mentioned a pencil case. Matching the product type against the name fixed the issue. The 60-question regression now grades Arabic names, the first page of broad searches, quantities for each alternative and current illustrative prices. The larger range changes the cheapest pen and makes a pen and notebook bundle possible under SAR 20. Original outcomes remain in the previous report. These are offline checks with overlapping cases.

The [field suite](scripts/field-evaluation.ts) uses separate staff-side reads of fictional products, authors, publishers, stock, copies and shelves. The assistant only receives the question and public conversation context. Grading includes Saudi Arabic, English, spelling errors, unavailable products, ambiguous references, follow-ups, combined prices and quantity requests. The suite was authored as part of this review. It has no independent human rating. Its first run met the numerical target. The retest should not be presented as unseen accuracy.

Three first-run failures involved a joined Arabic preposition, unavailable copies included in a borrowing search and a currency word left in the topic after parsing a price. The changes normalize those terms and apply availability to borrowing searches. Individual first and final outcomes are included in the results file.

Both 197-case runs used 191 local interpretations, six guard responses and 353 record comparisons. The [original questions](data/conversation-cases.json) are unchanged. The original command still exits nonzero.

- Cases 82–86, 159–161 and 188–189 expect a specific dismissive joke. Corrected grading requires a library redirect, no unrelated cards and no legacy joke.
- Cases 110–112 expect a single Python title. Two exist. Corrected grading verifies the ordered results from case 109 and checks the second title's author, availability and location against the database.
- The extra ordinal check assumes *Clean Code* is available. The local fixture had zero available copies. Corrected grading requires the unavailable explanation, suppression of the card on an availability-only request and a fresh check of the selected book on the next turn.

The earliest saved report retained 197 questions and executed 62. An earlier provider-enabled replay reached 180/197 with 149 DeepSeek responses, 42 fallbacks and six guards. Four additional misses involved a requested publisher, a genre follow-up, an opinion about a named book and a misspelled title. They passed offline. The earlier provider-enabled bilingual run scored 26/42. The provider returned HTTP 402 during earlier testing and a prior balance check returned unavailable. No credits were purchased. Live-model quality on this release is unverified.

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
| Restart and outage | Staff session persisted across a server restart. During database downtime the products API returned a generic 503. Staff access and all 18 original products were available after PostgreSQL restarted |

Counts overlap. These results cover the tested cases and do not constitute a penetration test or a guarantee of perfect security.

Chrome tests covered manual reset, discarded drafts, idle timeout using a controlled browser clock, a failed reset followed by retry, Back navigation, rejection of an old chat cookie and rejection of both original and replayed checkout cookies after exit. The ordinary page address contains no reference. The shared-device setting blocks downloads through the screen and PDF endpoint. The personal-device configuration was tested separately for QR decoding, printing and PDF generation. Device management is still needed for operating-system print destinations, password managers and browser history.

Five purchases competed for the last retail unit. One succeeded and four received conflict responses. A duplicate two-unit order produced one transaction. Tests exercised stock and price changes, six circulation races, expiration of a missed reservation, continued blocking by an overdue loan, cancellation, returns, role restrictions, account deactivation and logout.

The idle sample recorded zero new frames. Header layout checks passed at widths of 320, 390, 768, 1024 and 1440 pixels. Chrome covered touch emulation, keyboard, mouse, WebGL fallback, shelf navigation, product filters, loading failure and retry, form editing, payment choices, purchasing, borrowing and the staff desk. The book-checkout card selection used a simulated assistant response. Separate chat checks exercised the actual assistant. Some staff workflows were tested through APIs. Physical kiosk hardware, every browser and form combination, sustained load and formal accessibility certification remain unverified.

## Navigation measurement

We alternated the prior production build on port 3126 and the release on port 3000 in the same headless Chrome process. The earlier camera and reading room sources matched the prior commit. Each new page loaded the same 62 available titles at 1280 × 800 CSS pixels, device pixel ratio 2, on an Intel Arc 140T. Each column is a median of three trials. See the [six samples](docs/navigation.json) and [benchmark](scripts/profile.mjs).

| Metric | Before | After |
| --- | ---: | ---: |
| Average draw calls per rendered frame | 115.9 | 53.8 |
| Synthetic 200 px drag to approximately 90% of requested heading | 186.8 ms | 94.6 ms |
| Button click to first observed render | 25.5 ms | 29.3 ms |
| All cover images loaded from navigation start | 1,116 ms | 748 ms |
| JS heap after garbage collection | 8.20 MiB | 7.81 MiB |
| Mean frame interval | 33.09 ms | 33.05 ms |
| 95th percentile frame interval | 49.1 ms | 35.6 ms |
| Rendered frames per second | 30.22 | 30.26 |

The five-second rotation test counts frames that actually updated the scene. The browser's median idle animation callback rate was approximately 30 Hz for both builds in this comparison. Earlier separate trials reached about 60 FPS on both builds. The improvement was in drag response and rendering work. Click latency increased by about 4 ms in the paired sample. These short tests do not establish sustained 60 FPS. Heading timing measures the application update, not display scan-out. The heap measure excludes GPU and native memory. The integration sample saw 44 draw calls facing the opening shelves and zero idle updates.

To repeat the paired trial, serve both builds on loopback against equivalent catalogs and run `node scripts/profile.mjs http://127.0.0.1:3126 2 http://127.0.0.1:3000`. The initial unpaired timing used polling for loaded covers. The paired benchmark observes the final cover event directly and sorts frame intervals before computing percentiles.

## Bilingual browser run

The production check switches language inside an open dialog, confirms persistence after refresh, filters and pages the studio, switches notebook colors, finds a book by Arabic title, submits an Arabic chat question and checks mobile checkout with Arabic digits. It verifies required-field feedback and that the visitor can change language at payment without losing the form. The isolated integration run covers the bilingual staff product list, translated sale receipt and PDF generation with a personal-device configuration.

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

With a production server running on port 3000, run `node scripts/bilingual.mjs` and then `node scripts/profile.mjs http://127.0.0.1:3000 2`. Stop other test browsers before profiling. The UI test writes screenshots under reports and does not submit a purchase.

The original replay has the expected failures above. Raw reports are local and excluded from Git. Provider-enabled commands `npm run test:history` and `npm run test:acceptance` require a configured key and can incur charges.

## Scope

Payments are simulated. A checkout handles a copy or a quantity of one product. Guest contact details do not verify identity. The customer and staff interfaces support Arabic and English. Original cover art, author and publisher names, codes and untranslated staff-entered content retain their source text. Native date controls, print dialogs and browser menus depend on the device locale. The assistant supports English and Arabic, with limited understanding of unfamiliar phrases. Its short-lived search context is process-local. Staff credentials, server sessions and request counters use PostgreSQL. No hosted deployment was performed.
