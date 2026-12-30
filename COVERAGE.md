# Coverage map — InPulse Recruit (staging)

Feature-by-feature map of the candidate (student) and HR (recruiter) apps against the specs
that cover them. Status legend:

* ✅ covered by passing tests
* 🐞 covered, and a `test.fail` known-bug test documents the wrong behaviour (bug id in brackets)
* 🔒 gated: the test exists but is skipped unless `E2E_ALLOW_UNDELETABLE=1` (creates data the UI cannot delete)
* ⛔ gap: not automated (the reason is given)

Writes are protected. HR projects run behind the `writeGuard` fixture: every non-GET API call
except sign-in/refresh/logout and read-only scoring is aborted, and so is the search GET (it
writes search history). Candidate tests that open forms use `page.route` to abort or mock writes,
unless the test creates data and deletes it again in the same test.

## Public / authentication (`tests/auth`, `tests/api`)

| Feature | Status | Spec |
| --- | --- | --- |
| Sign-in page render, version, links (Sign Up, Forgot, Terms, Privacy) | ✅ | auth/signin, auth/public-pages |
| Valid login (candidate, HR), wrong password, terms checkbox | ✅ 🐞 (empty sign-in raw error) | auth/signin |
| Email format validation before the API is called; password show/hide | ✅ | auth/public-pages |
| Sign-in network error / API 500 (mocked) | ✅ | auth/public-pages |
| SSO "Login with inpulse" button present | ✅ (the flow itself ⛔: external IdP) | auth/public-pages |
| Redirect back to the requested page after sign-in (`?redirect=`) | ✅ | auth/redirect, candidate/session |
| Logout clears the token; Back does not reopen the app | ✅ | auth/redirect, auth/signin, hr/hr-settings |
| Sign-up form validation, password toggles | ✅ 🐞 [N-LABEL] | auth/signup, auth/public-pages |
| Sign-up submission (real account) | ⛔ creates an account and sends a verification email |  |
| Forgot password: validation, success (mocked), network error | ✅ | auth/password-recovery |
| Reset password: toggles, validation, invalid token (mocked) | ✅ 🐞 [N-RESET] | auth/password-recovery |
| Real reset e-mail flow | ⛔ would send an email and change the password |  |
| Verify-email / magic-link / handoff (`/auth/handoff`) invalid & failed states; `/?token=` redirect; `/auth/inpulse` bridge | ✅ | auth/password-recovery, auth/handoff, mocked/auth-inpulse-bridge |
| Public Jobs Board (`/jobs`, `/` redirect), Guest Preview Gate (`preview_limit`, `rate_limit`), restricted sidebar `AuthEntryDialog` | ✅ | public/public-jobs |
| Public Job Details (`/jobs/:jobId`), 404/500 retry, Skill Gap auth prompt | ✅ | public/public-jobs |
| Public Platform Event Details (`/events/:eventId`), Register auth dialog, 404 | ✅ | public/public-events |
| Industry Mentor Registration (`/industry-mentors`, `/industry-mentors/`): cover, form validation, custom "Other" sector, mentoring toggle, photo upload, submit & reset | ✅ | public/industry-mentors |
| Terms of Use / Privacy Policy and cross links | ✅ 🐞 [N-TERMS] | auth/public-pages |
| API: CORS, wrong password 401, sign-in + refresh, refresh error codes | ✅ 🐞 [Bug 27] | api/health |
| API / static shell response time budgets | ✅ | api/perf |

## Candidate (`tests/candidate`)

| Feature | Status | Spec |
| --- | --- | --- |
| Home: welcome, stats, version, user menu | ✅ 🐞 (greets by email handle) | home |
| Home: recommended jobs empty state (mocked); API 500 | ✅ | navigation, error-states |
| Side nav links, notifications panel, Action Required, Complete profile, View All Jobs | ✅ | navigation |
| "Verify email" action | ⛔ sends an email |  |
| My Jobs: tabs, search, filters, first job time, API 500 | ✅ 🐞 [Bug 8] | jobs, error-states |
| Job detail, CTC/type format, gap analysis, Apply button | ✅ 🐞 (salary/title case) | jobs |
| Easy Apply | ✅ checks the dialog response only; a real submission ⛔ applies to a real job | jobs |
| Unknown job → "Job Not Found"; job API 500 | ✅ | navigation, error-states |
| Events page: filters, Completed, search, empty search, API 500 | ✅ | events-page, error-states |
| Unknown event id → events list | ✅ | navigation |
| Onboarding: 8 steps, step bar, Career Aspiration | ✅ | onboarding |
| Personal info: name/year/phone validation, Cancel | ✅ 🐞 (year shows 0) | onboarding, form-validation |
| Portfolio: add + delete, platform list, validation, offline save | ✅ | portfolio, form-validation, error-states |
| Projects: validation, single publish, list/search | ✅ 🔒 (publish) | projects |
| Awards: certificate required before Add, certificate upload | ✅ | awards |
| Experience: add + delete, validation, skills, "Currently work here" | ✅ 🐞 (Bug 15) | experience, form-validation |
| Events (self-added): fields, future date, VERIFIED badge | ✅ 🐞 | events-section, form-validation |
| Marks card: 8 semesters, SGPA, quick add form | ✅ | onboarding, form-validation |
| Marks card upload / SGPA save | ⛔ no delete in the UI |  |
| Profile: header, 10 tabs, deep links, availability options | ✅ | profile |
| Availability change | ⛔ changes the profile HR sees; no safe way to restore it in a parallel suite |  |
| Resume: View/Replace shown; Replace with a failed upload (aborted) | ✅ | profile, error-states |
| Resume replace (real upload) | ⛔ would replace the account's real resume |  |
| GitHub connect: read-only scopes, redirect_uri | ✅ 🐞 | github |
| GitHub OAuth round trip | ⛔ needs a real GitHub login and an external consent screen |  |
| Candidate Gigs (`/gigs`, `/gigs/:gigId`, `/gigs/:gigId/gap-analysis`): tabs, filters, empty states, gig detail, `ApplyToGigDialog` multi-step screening/proposal validation & submission, applied proposal view, 404 | ✅ | candidate/gigs, mocked/candidate-gig-apply |
| Mindset Assessments (`/assessments`, SSMS, Rank-Projects): list, cooldown retry note, fullscreen gate, SSMS & Rank-Projects flows | ✅ 🔒 (live submit) | candidate/mindset-assessments |
| Project Details & Problem Statements (`/projects/:id`, `/problem-statements/:id`, `/projects/add`, `/problem-statements/:id/projects/add`): populated & 404 states | ✅ | candidate/projects-and-problems, mocked/candidate-projects-problems |
| Platform Event Registration (`/events/:eventId`): free registration, incomplete-profile dialog, 404 redirect | ✅ | candidate/events-page, mocked/candidate-events-registration |
| GitHub OAuth & App Callbacks (`/github/auth/callback`, `/github/app/callback`): missing params, success & failure redirects | ✅ | candidate/github, mocked/candidate-github-callbacks |
| Messages (`/messages`): room list, open thread (`?room_id=`), mark read, send message, file-type validation, profile navigation, empty state | ✅ | candidate/navigation, mocked/messaging |
| Unknown route / HR-only routes | ✅ 🐞 [N-404] | navigation |
| Session: no session, invalid token, refresh with a valid cookie, superseded session | ✅ 🐞 [Bug 27] | session |

## HR (`tests/hr`)

| Feature | Status | Spec |
| --- | --- | --- |
| Home: welcome, search box, filters (College popover), Reset, recommended profiles | ✅ | hr-shell |
| Nav links, notifications, user menu → Settings, Assessments "Coming Soon" | ✅ | hr-shell |
| HR Gigs (`/gigs`) & Proposals (`/gigs/:gigId/proposals`): tabs, search, sort, new proposals banner, preview dialog, publish/assign/cancel AlertDialogs, select-all review navigation, 404 | ✅ | hr/hr-gigs, mocked/hr-gigs-lifecycle |
| HR Assessments Detail (`/assessments/:label`), Shared Profiles (`/share/:id`), and HR Profile Feedback sheet (`LeaveFeedbackButton`) | ✅ | mocked/hr-assessments-and-share |
| TPO Role (`recruitment-tpo`): sidebar, Post a Job dialog without Gig tab, Dashboard/Jobs/Settings, HR-only route RBAC denials | ✅ 🐞 [N-TPO-AI] | tpo/tpo-smoke, mocked/tpo-rbac-and-views |
| AI Gig Listing Builder (`/job-creation/ai`): session resume/new, streaming chat, draft preview dialog, step gating, missing conversation state | ✅ | hr/hr-ai-listing-builder |
| Post Job / Gig dialog: Job tab (PDF upload + Job Builder) and Gig tab (Start with AI + Gig Builder) | ✅ | hr/hr-shell |
| Internal Alumni Directory (`/`): count badge, search, filters, Reset, empty state, Add Alumni form | ✅ | internal/alumnis |
| Cross-role Journeys: HR publish job -> Candidate discovery; Candidate CGPA edit round-trip | ✅ 🔒 (hiring) | journeys/hiring, journeys/profile-edit |
| Candidate routes (/my-jobs) → error page + Go Home; unknown route | ✅ 🐞 [N-404] | hr-shell |
| Messages | 🐞 [N-MSG] | hr-shell |
| Dashboard: stats, tables, View all | ✅ 🐞 [N-A11Y-H1, H3] | hr-dashboard |
| Applicants list, status/category filters, Pending filter | ✅ 🐞 [N-DUPROW] | hr-dashboard |
| Applicant review page, stage dropdown opened (never changed) | ✅ | hr-dashboard |
| Changing an applicant's stage, sending invites | ⛔ forbidden (real applicants); writeGuard blocks it |  |
| Jobs list: columns, search, empty result, status/priority/department filters | ✅ | hr-jobs |
| Job row actions: preview, share link, recommended profiles, rank, edit | ✅ 🐞 [N-TIP, N-A11Y-BTN] | hr-jobs |
| Close job | 🐞 [N-CLOSE] | hr-jobs |
| Unknown HR job id | 🐞 [N-HRJOB404] | hr-jobs |
| Jobs API 500 | ✅ | hr-jobs |
| Job creation: fields, deadline calendar, Next gating, Save blocked → toast | ✅ | hr-job-creation |
| Salary validation (min>max, negative, CTC) | ✅ 🐞 [N-SALSTALE, N-CTC, H-SAL] | hr-job-creation |
| Preview, skill picker, skill toast | ✅ 🐞 [H6, Bug 15, N-SKILLDUP] | hr-job-creation |
| Edit job prefilled; Back to Dashboard | ✅ | hr-job-creation |
| Save/publish a job | 🔒 undeletable, publishing notifies candidates | hr-job-creation |
| Search history: list, pagination, filter, query detail; Viewed Profiles | ✅ | hr-search |
| Candidate profile (all tabs), profile-view POST blocked | ✅ | hr-search |
| Unknown profile id → home | ✅ | hr-search |
| Search failure (mocked 500) | ✅ | hr-search |
| New search | 🔒 writes undeletable history | hr-search |
| Settings: org info, personal details, Cancel discards, Change Password dialog | ✅ 🐞 [N-CPW] | hr-settings |
| Changing password / saving settings | ⛔ forbidden by the brief |  |

## Cross-cutting

| Area | Status | Where |
| --- | --- | --- |
| Accessibility (axe WCAG 2.1 A/AA, serious + critical) on 7 public, 9 candidate and 9 HR pages | ✅ "no new violations" + 🐞 [A11Y] "zero violations" | tests/quality/*-a11y, utils/a11y.ts |
| Performance: content time, LCP (Chromium), API max/median per page | ✅ | tests/quality/*-perf, utils/perf.ts |
| Firefox, WebKit, Pixel 7, iPhone 14: `@smoke` tests for auth, candidate, HR | ✅ (WebKit ⛔ on the dev box: see README) | playwright.config.ts |
| 5xx watcher, unexpected 401 annotation | ✅ every test | fixtures/test.ts |

## Gaps that cannot be automated safely

1. **Real-applicant changes.** Stage changes, invites, emails, rejection/acceptance. Forbidden, and the writeGuard aborts them.
2. **Undeletable data.** Publishing projects or HR jobs, HR searches (they write history), marks-card uploads. Gated with `E2E_ALLOW_UNDELETABLE=1` where a test exists.
3. **Email-driven flows.** Sign-up verification, real password reset, the "Verify email" action and magic-link sign-in. They need a mailbox and would send email.
4. **Password changes.** The forgot/reset/change-password APIs are always mocked or blocked.
5. **External OAuth.** The GitHub app/OAuth callback and the inpulse SSO need third-party logins.
6. **Easy Apply submission.** It would apply the QA account to a real recruiter's job.
7. **WebKit on the dev box.** It runs in CI (`npx playwright install --with-deps`). On the dev box the system libraries could not be installed (apt mirror errors), so `E2E_NO_WEBKIT=1` is set there and iPhone 14 is emulated with Chromium.
