# Pruning plan — lean PRO-account MVP

Back to [TESTING](TESTING.md) · bugs in [BUGS](BUGS.md).

**Goal:** a lean, free, MIT open-source MVP. One plan — the **PRO account** — for every user, no
billing, no AI, no Sentry, no mock prices, only the emulators the app needs, and docs that describe
only what exists. Every change ships as its own small PR, test-first.

## How each PR is tested

1. Write the failing test that proves the problem (or the new behaviour) and commit it **red**.
2. Make the change until it is green. Never delete, skip or weaken a test to pass; a test whose
   feature is deleted is deleted with that feature.
3. Run all four checks — `npm run test:unit`, `npm run test:rules`, `npm run test:integration`,
   `npm run build` (dist name guard clean). A run that executes zero tests is **inconclusive**.
4. Re-seed and start the stack (`npm run seed`, `npm run start:all`) and smoke-test the app:
   register, add a portfolio, add a coin + transactions, delete them, Journal, Learn, admin login.
5. Push and open the PR.

## Baseline (before any change)

| Check | Result |
|---|---|
| Unit | 1270 / 1270 passed (108 files) |
| Rules | 49 / 49 passed |
| Integration (live callables) | 81 / 81 passed |
| Build | clean, no investor names in `dist/` |

**Dev ports with `npm run start:all`:** 14 listening, all on `127.0.0.1`. Needed: 3000 (Vite),
9099 (auth), 8080 (Firestore), 5001 (functions). Firebase-internal: 4400, 4500, 9150, 8587.
Optional: 4000 (Emulator UI), 8085 (pubsub, scheduled jobs). Unused: 9199 (storage — the app has
no Storage), 5000 (hosting, serves `dist/`). Eventarc 9299 and tasks 9499 always start with the
functions emulator and cannot be switched off.

## PRO account limits and cost

**PRO account = 5 portfolios · 50 coins per portfolio · 300 transactions per coin**, hardcoded
(no admin editor), for every user. Signups are capped at **1,000 accounts** (trashed accounts
count, admin accounts do not).

| Limits | Max docs / account | Max storage / account | 1,000 maxed accounts | Worst case / month | Realistic / month (1,000 users) |
|---|---|---|---|---|---|
| Old Free 3/30/300 | 27k | 50 MB | 49 GB | ~$500 | ~$3–6 |
| Old Pro 6/100/1000 | 600k | 1 GB | 1 TB | ~$5,600 | ~$3–6 |
| **PRO 5/50/300** | **75k** | **139 MB** | **136 GB** | **~$840 → ~$440** after BUG-233 | **~$3–6** |

Worst case = every account full, app opened 3×/day. Realistic = ~15 coins × 5 transactions,
2 opens/day. Firestore Standard: reads $0.03, writes $0.09 per 100k (single region; multi-region
about double), storage ~$0.18/GiB-month, free tier 50k reads + 20k writes/day + 1 GiB. Auth and
Functions are $0 at this scale. CoinGecko cost is flat (independent of users). Filling one account
to the limit takes ~150 days at the server's 500 transactions/day guard.

## PR sequence

Merged in this order; each PR is based on the previous one. Every branch is `claude/<name>`.

**Hardening (bugs found by the cost review)**

| PR | Change | Proven by |
|---|---|---|
| `prune-00-test-plan` | this file + BUG-230…235 | — |
| `prune-01-closed-doc-shapes` | closed field lists + tight size caps on portfolio / coin / transaction / user / learn docs | BUG-230 rules tests |
| `prune-02-server-owned-deletes` | coin / portfolio / transaction deletes become one server callable that removes the whole subtree and keeps counters exact; admin delete + trash purge verified to leave nothing behind | BUG-232 rules + integration tests |
| `prune-03-remove-reconcile` | `reconcileMyCounters` removed (founder: not needed after prune-02) | BUG-231 integration + unit tests |
| `prune-04-single-app-open-read` | app open loads meta only; `watchCoins` is the single transaction read | BUG-233 unit test |
| `prune-05-ratelimits-cleanup` | `rateLimits` stops growing | BUG-234 test |
| `prune-06-search-no-mock-price` | Search never shows or stores a mock price | BUG-235 unit test |
| `prune-view-as-client` | admin "View as" removed from the admin app (button, reason form, read-only overlay, hook + API wrapper); the user screen keeps only account counts | VIEW-AS-OUT unit tests |
| `prune-view-as-server` | `viewUserAsAdmin` callable + `openapi.json` entry removed; `lookupUser` returns basic info only; docs swept | VIEW-AS-OUT integration test |

**Pruning**

| PR | Change |
|---|---|
| `prune-07-pro-plan-server` | one hardcoded PRO plan in rules + functions; `tier` and the plan-choice gate removed; default portfolio created at registration |
| `prune-08-pro-plan-client` | plan modal + welcome plan popup out; one **PRO** tag in app and admin |
| `prune-09-billing-user-paypal` | PayPal subscriptions, webhook, billing sweep, `/pro-success`, Premium contact screen out |
| `prune-10-billing-user-copy` | billing copy out of landing / privacy / terms / openapi |
| `prune-11-admin-billing-server` | `setUserTier`, `setPremiumLimits`, `listWebhookEvents`, revenue + billing stats out |
| `prune-12-admin-billing-ui` | Plans & Pricing, billing filters / status / charts / switches out |
| `prune-13-ai-user-server` | `researchAsk`, `ai-*.js`, `validate-output.js`, the `aiResearch` switch out |
| `prune-14-ai-user-client` | Ask chat, "Ask AI", conviction pills + mock evidence out (Research scope per questions) |
| `prune-15-ai-admin` | AI settings, provider key, AI budget out |
| `prune-16-account-cap-1000` | server-enforced 1,000-account signup cap + "N / 1,000" on admin Overview |
| `prune-17-sentry-out` | Sentry removed from client + server + CSP |
| `prune-18-hardcoded-prices` | remaining hardcoded / fallback prices and info out |
| `prune-19-dev-ports` | dev stack starts only the emulators the app uses |
| `prune-20-docs` | `docs/decisions/main-plan.md` (PRO account), billing + AI docs deleted, every date removed, CLAUDE.md + README updated |

## Red tests (written, run, not yet committed)

Each lands as the first commit of its fix PR.

| Test | Tier | Result now |
|---|---|---|
| BUG-230: owner cannot add an unknown field to a portfolio doc | rules | ❌ fails (allowed today) |
| BUG-230: … to a coin doc | rules | ❌ fails |
| BUG-230: … to a transaction doc | rules | ❌ fails |
| BUG-230: a legitimate rename / amount edit still succeeds | rules | ✅ passes (guards the fix) |
| BUG-232: owner cannot delete a coin doc directly | rules | ❌ fails (allowed today) |
| BUG-232: owner cannot delete a portfolio doc directly | rules | ❌ fails |
| BUG-233: app open never calls `getCoins` | unit | ❌ fails (called once) |
| BUG-235: Search never shows or stores the mock price | unit | ❌ fails (mock price rendered) |

Still to write once the open questions are answered: BUG-234
(rateLimits), the PRO-limit tests for `prune-07`, and the 1,000-cap tests for `prune-16`.
