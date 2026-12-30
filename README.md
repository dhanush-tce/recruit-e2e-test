# Inpulse Recruit – E2E regression suite (Playwright)

End-to-end tests for the Inpulse Recruit staging app
(<https://inpulse-staging-recruitment.web.app>, API `https://staging.api.inpulse.education`).
They cover the candidate (student) and HR (recruiter) flows, plus API health checks.

## Setup

```bash
npm ci
npx playwright install --with-deps chromium   # first time only
cp .env.example .env                          # then fill in the values
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `BASE_URL` | App URL (default: staging) |
| `API_URL` | API URL (default: staging API) |
| `CANDIDATE_EMAIL`, `CANDIDATE_PASSWORD` | Candidate test account |
| `HR_EMAIL`, `HR_PASSWORD` | HR account. **If `HR_PASSWORD` is empty every HR test is skipped** with a message. |
| `E2E_ALLOW_UNDELETABLE` | `1` = also run tests that create data the UI cannot delete (published projects, published HR jobs). Default `0`. |

Credentials are only read from the environment (`.env` locally, GitHub secrets in CI). `.env` and
`auth/*.json` (saved sessions) are git-ignored. Quote values containing `#` in `.env`
(`CANDIDATE_PASSWORD="abc#123"`), otherwise dotenv treats the rest as a comment.

## Running

```bash
npx playwright test                         # everything (setup + api + auth + candidate + hr)
npx playwright test --grep @smoke           # smoke only (~fast)
npx playwright test --grep-invert @known-bug   # skip known-bug tests
npx playwright test --project=candidate     # candidate only (runs setup first)
npx playwright test --project=hr            # HR only (runs setup first)
npx playwright test --project=api --project=auth
npx playwright test tests/candidate/jobs.spec.ts --headed   # one file, visible browser
npx playwright test --ui                    # interactive UI mode
```

`npm test`, `npm run test:smoke`, `npm run test:candidate`, `npm run test:hr` and `npm run report` are shortcuts.

## Projects

| Project | What it does |
| --- | --- |
| `setup` | Signs in once per role through `/signin` and saves `auth/candidate.json`, `auth/hr.json`, and (if configured) `auth/internal.json`. |
| `api` | API health and response-time budgets: CORS preflight, wrong-password 401, sign-in + refresh, refresh error codes. No browser login. |
| `public` | Unauthenticated public experiences: Public Jobs Board & Guest Preview Gate (`/jobs`, `/jobs/:id`), Public Platform Events (`/events/:id`), and standalone Industry Mentor Registration (`/industry-mentors`). |
| `auth` | Auth flows with a clean browser: sign-in/up, forgot/reset password (mocked), verify-email/magic-link/handoff (`/auth/handoff`), legal pages, redirect after sign-in, logout. |
| `mocked` | Self-contained mocked-session E2E suites (`utils/mock-session.ts`, zero credentials required): TPO RBAC & shell, Messaging workspace, Candidate Gig Gap Analysis & `ApplyToGigDialog`, HR Gigs lifecycle & preview dialogs, HR `/assessments/:label` Invite flow, `/share/:shareableLinkId`, HR Profile Feedback sheet, Student Event registration, GitHub OAuth/App callbacks, populated Project & Problem Statement views, and `/auth/inpulse`. |
| `candidate` | Candidate UI (uses `auth/candidate.json`): home, onboarding, profile, portfolio, experience, projects & problem statements, awards, events, jobs, **gigs**, **mindset assessments (list, cooldown, SSMS, rank-projects)**, GitHub, error states, session refresh. |
| `hr` | HR UI (uses `auth/hr.json`), behind the **write guard**: home, dashboard/applicants, jobs, job creation, **HR gigs & proposals**, **AI Gig Listing Builder (`/job-creation/ai`)**, search/history/profiles, settings. |
| `tpo` | Live TPO UI smoke & RBAC checks (uses `auth/tpo.json`, skipped if `TPO_EMAIL`/`TPO_PASSWORD` are unset). |
| `internal` | Internal admin UI (uses `auth/internal.json`): Alumni directory (`/`) search, filters, Reset, and Add Alumni form. |
| `journeys` | Multi-actor cross-role journeys (`fixtures/journey.ts`): HR->Candidate hiring flow (gated by `E2E_ALLOW_UNDELETABLE=1`) and candidate profile-edit round-trip. |
| `public-quality`, `candidate-quality`, `hr-quality` | Accessibility (axe-core, WCAG 2.1 A/AA) and performance budgets (`tests/quality`). |
| `<area>-firefox`, `<area>-webkit`, `<area>-pixel7`, `<area>-iphone14` | `@smoke` tests of `public`, `auth`, `candidate` and `hr` on Firefox, WebKit (desktop Safari), Pixel 7 and iPhone 14 emulation. |

Useful switches (in `.env` or the shell):

* `E2E_CROSS_BROWSER=0` drops the firefox/webkit/mobile projects (`npm run test:desktop`).
* `E2E_NO_WEBKIT=1` drops the WebKit projects and emulates iPhone 14 with Chromium. Use it on machines where
  `npx playwright install --with-deps webkit` cannot install WebKit's system libraries. CI installs all three browsers
  with `--with-deps`, so it runs real WebKit.
* `E2E_BUDGET_CONTENT_MS`, `E2E_BUDGET_LCP_MS`, `E2E_BUDGET_API_MAX_MS`, `E2E_BUDGET_API_MEDIAN_MS` override the perf budgets.
* `E2E_ALLOW_UNDELETABLE=1` enables tests that create data the UI cannot delete (off by default).

Scripts: `test`, `test:smoke`, `test:desktop`, `test:public`, `test:mocked`, `test:auth`, `test:candidate`, `test:hr`, `test:tpo`, `test:internal`, `test:journeys`, `test:gigs`, `test:mindset`, `test:api`, `test:quality`, `test:a11y`, `test:perf`, `test:cross`, `report`, `typecheck`.

See **[COVERAGE.md](COVERAGE.md)** for the feature-by-feature coverage map and the gaps that are deliberately not automated.

## HR write guard

Every HR project gets the automatic `writeGuard` fixture (`fixtures/test.ts`). It aborts **every non-GET request to the
API** except sign-in, refresh, logout and the read-only `/recruit/v1/jobs/profile-relevance` scoring call. It also
aborts `GET /recruit/v1/search?query=…`, because that request runs a search *and* stores it in the undeletable search
history. Blocked calls appear as a `write-blocked` annotation. So even a wrong selector cannot change an applicant's
stage, send an invite or email, record a profile view, save a job, change the password or add search history.
A test can allow a URL with `writeGuard.allow.push('/path')` (only gated tests do), and `page.route` handlers in a test
still run first, so error states can be mocked.

Candidate tests that only check validation abort writes with `page.route` in the same way. Tests that create data
(portfolio, experience) delete it again in the same test.

## Accessibility and performance

* `utils/a11y.ts` runs axe (WCAG 2.1 A/AA) and keeps **serious and critical** violations. The results are attached as
  JSON and summarised in an `a11y` annotation. Each page has two tests:
  * `no new serious/critical violations` (regular test): fails if a rule outside the page area's known list
    (`KNOWN_A11Y`) appears;
  * `zero serious/critical violations` (`test.fail` + `knownBug('A11Y')`): documents the existing violations and turns
    red once a page becomes clean, so the known list can be tightened.
* `utils/perf.ts` measures time-to-content, LCP (Chromium) and API response times per page against lenient budgets
  based on measured staging values (content 30 s, LCP 8 s, slowest API call 15 s, median API call 4 s). The values are
  attached as `perf` annotations.

## Sessions (important)

Staging has been seen enforcing **one session per account**: a new sign-in invalidated the refresh token
of older sessions (`/v1/auth/refresh` then returned 400). On 16 Nov 2026 an older session's refresh worked again, so
the rule may have been relaxed. The suite works either way. Access tokens live 15 minutes. The
`storageState` fixture in `fixtures/test.ts` therefore checks the saved token before each test and,
if it expires within 5 minutes, signs in again through the API and writes a per-worker state file
(`auth/<role>-worker<N>.json`). Do not run two copies of the suite against the same account at the
same time (the CI workflow uses a `concurrency` group for this).

## Reading the report

```bash
npx playwright show-report        # opens playwright-report/index.html
```

* Failed tests have a screenshot, video and trace (`npx playwright show-trace <trace.zip>`).
* Annotations on each test: `issue` (known bug id), `timing`, `easy-apply` (what the Easy Apply dialog said),
  `unexpected-401` / `api-5xx` (from the network watcher), `app-version`.
* `test-results/results.json` has the machine-readable results.

## How known-bug tests work

Open bugs from the QA report are written as tests that assert the **correct** behaviour and are
declared with `test.fail(...)` plus an `issue` annotation and the `@known-bug` tag:

```ts
test.fail(
  'redirect_uri points at the deployed app, not localhost',
  knownBug('Bug 2', 'GitHub OAuth redirect_uri is http://localhost:5173/...'),
  async ({ page }) => { /* assert the correct behaviour */ },
);
```

* While the bug exists the assertion fails, Playwright reports it as **expected to fail**, and the run stays green.
* When the bug is fixed the test passes, Playwright reports **"Expected to fail, but passed"** and the run goes red.
  That is the signal: change `test.fail(` back to `test(` (use `regression` instead of `knownBug(...)`) and close the ticket.

Bug ids follow the QA report (`Bug 1`…`Bug 27`, `H1`…`H8`); new findings use `N-*` / `NEW-*` ids.

## Network / console watcher

`fixtures/test.ts` adds an automatic `apiWatcher` fixture to every UI test:

* any **5xx** from the API fails the test (attachment `api-5xx.txt`), unless the test sets `apiWatcher.allow5xx = true`;
* any **401** outside `/v1/auth/signin` and `/v1/auth/refresh` is recorded as an `unexpected-401` annotation;
* browser console errors are attached as `console-errors.txt`.

## Test data and safety rules

* Anything the suite creates is named `E2E <yyyymmdd-hhmm> …` (see `utils/data.ts`) and deleted at the end of the test
  where the UI allows it (portfolio links, experience entries).
* Things the UI cannot delete are **not created** by default: project publishing and HR job publishing are intercepted /
  stopped before the final click unless `E2E_ALLOW_UNDELETABLE=1`.
* Sign-up never creates an account (the request is aborted, except for a too-short password the server rejects).
* Easy Apply never submits a real application (apply requests are aborted).
* GitHub is never opened: the OAuth navigation is intercepted and only its URL is checked.
* HR tests never change a real applicant's stage, never send invites, and only open (then cancel) the Change Password dialog.

## Adding tests

1. Put page logic in `pages/` (prefer `getByRole` / `getByLabel` / `getByText`; fall back to CSS only for icon-only buttons).
2. Add a spec under `tests/<area>/`, import `test`/`expect` from `fixtures/test` (not from `@playwright/test`) so the
   session refresh and network watcher apply.
3. Tag it: `smoke` / `regression` from `utils/tags.ts`, or `knownBug('id', 'summary')` with `test.fail(...)`.
4. Use `e2eName('label')` for created data and clean it up in the same test.
5. Staging is slow: rely on web-first assertions (`await expect(locator).toBeVisible()`), not fixed sleeps.

## CI

`.github/workflows/e2e.yml` runs nightly (02:00 IST) and on manual dispatch (optional `grep` input such as `@smoke`).
Add repository secrets `CANDIDATE_EMAIL`, `CANDIDATE_PASSWORD`, `HR_EMAIL`, `HR_PASSWORD`. The HTML report is uploaded
as an artifact on every run; traces/videos are uploaded on failure.

## Layout

```
playwright.config.ts      projects, timeouts, reporters (testIdAttribute = data-test-id)
fixtures/test.ts          session refresh, API/console watcher, HR write guard
fixtures/journey.ts       multi-actor openActor() & snap() for cross-role journeys
utils/                    env, auth (API sign-in), test data, tags, a11y, perf
pages/                    page objects (SignIn, SignUp, AppShell, public/*, candidate/*, hr/*)
tests/setup/              auth.setup.ts (storageState per role)
tests/api/                API health, API response-time budgets
tests/public/             public jobs board & guest preview gate, public events, industry mentors
tests/mocked/             credential-free full-app flows: TPO RBAC, messaging, gig apply, HR gig lifecycle,
                          HR assessments/share/feedback, event registration, GitHub callbacks, projects, /auth/inpulse
tests/auth/               sign-in, sign-up, logout, password recovery, handoff/magic-link, legal pages, redirect
tests/candidate/          home, navigation, profile, onboarding, form validation, portfolio, experience, projects,
                          problem statements, awards, events, jobs, gigs, mindset assessments (SSMS & rank-projects),
                          GitHub, error states, session
tests/hr/                 shell/home, dashboard/applicants, jobs, job creation, gigs & proposals,
                          AI gig listing builder, search/history/profiles, settings
tests/tpo/                live TPO smoke & RBAC checks
tests/internal/           internal alumni directory
tests/journeys/           cross-role hiring journey, candidate profile edit round-trip
tests/quality/            axe accessibility + performance budgets (public, candidate, HR)
test-data/                cover.png, resume.pdf used for uploads
```
