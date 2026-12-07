# The collaboration and reliability brief (24 Nov 2026)

Brayden uploaded "MORI: end-to-end reliability and real-time collaboration — Brief for Claude Code",
which builds on the audit ("Engineering Audit & Action Brief"). Its ground rules are in the repo's
`CLAUDE.md` (on the Gate 1 branch). If the brief itself isn't in the conversation, ask him for it
before starting a gate. The essentials are below.

## Goal

Make SandBox reliable end to end, with real-time collaboration:
- collaborative document editing: Tiptap + Yjs over Supabase Realtime private channels, with an append-only update log
- a live structured workspace (tasks, widgets, canvas) through change notices and serialisable operations
- resilience: an outbox in IndexedDB, honest save states, version history
- a controlled rollout behind per-project flags

All on Supabase and GitHub Pages, with no framework. The one allowed build step is a pinned, vendored
bundle (`assets/vendor/collab-<version>.js`, built by `tools/build-vendor.mjs` with esbuild; CI checks
it's up to date).

## Gates (recommended order, D-01: 1 → 3 → 2 → 4 → 5)

| Gate | Covers | State (1 Dec 2026) |
|---|---|---|
| 1 Baseline reliability | A-01 staging and test identities, A-02 journeys, A-03 team lifecycle, A-04 consistency baseline, A-06 report skeleton | **Done on staging, draft PR [brayden-andersen/mori#5](https://github.com/brayden-andersen/mori/pull/5)** (`collab/gate-1-baseline`). 4 Dec 2026: e2e 54/54 green in 3 browsers, repeated; RLS 28/28. Gaps 1, 3, 7, 8 fixed, 2 and 4 improved (see the repo's `docs/qa/baseline-2026-11.md`); merged into demo/revamp and deployed as release 19. |
| 3 Live structured workspace | B-05, E2E-05/06, M-09: a `project-changed` trigger → `realtime.send` on `project:<pid>`; `workspace.apply(pid, ops)` and `state.applyTaskOps`; an IndexedDB outbox; conflict rules (ADR-002) | Not started |
| 2 Collaborative documents | B-01–B-04, M-01–M-08: spike first (ADR-001, D-02), then a Tiptap editor, a MORI provider, `doc_updates`/`doc_snapshots`, migration of old docs, the `projects.collab` flag | **Deferred** (D-02, 7 Dec 2026): Brayden keeps the current editor while SandBox is a prototype, and intends live editing later. Don't start it unless he asks. |
| 4 Resilience and recovery | A-05, B-06 version history, B-07 performance, accessibility and stress | Not started |
| 5 Controlled rollout | flags, monitoring, rollback drill | Not started |

## What Gate 1 contains (on its branch)

- `tools/lib/env.mjs`: staging settings from the environment or `.env`, and the production guard
  (refuses ref `ovchugvbujrqkowjalfx`).
- Migration `20261124120000_staging_test_accounts.sql`: `allow_test_accounts` and `test_email_domain`
  (both off by default) plus an extended `check_signup()`. **Not applied anywhere.**
- `tools/staging-seed.mjs`: 12 members `owner@`, `collab1–11@test.morisandbox.com`; owner connected
  to collab1–10, collab11 connected to nobody. `tools/staging-clean.mjs`.
- `tools/rls-check.mjs`: staging only; signs in owner and collab11 itself.
- `tests/serve.mjs` `MORI_ENV=staging`: serves `assets/js/config.staging.js` and swaps the CSP host.
  It refuses `.env`, `.git` and `tests/e2e/.auth`.
- `playwright.config.mjs`: the `demo-chromium` project always runs; the `e2e-*` projects run only
  when staging is configured. `tests/e2e/global-setup.mjs` signs members in with a password and
  completes sign-in at `/?auth=callback`.
- `tests/e2e/{fixtures,journeys,team,consistency}.spec.mjs`, with test titles tagged `[E2E-xx]`.
- `tools/report.mjs` → `reports/<date>-<sha>.md`; `.github/workflows/e2e-staging.yml` (skips until
  secrets exist; nightly; one run at a time).
- Docs: `CLAUDE.md`, `docs/staging.md`, `docs/adr/ADR-003-…` (Proposed),
  `docs/qa/baseline-2026-11.md`, `docs/security/review-2026-11-24.md`.

## Baseline findings (all confirmed in code)

1. A failed save reverts the change (`workspace.js:115`, `state.js:660`).
2. An edit to a just-deleted task vanishes (`state.js:688`).
3. Closures can't survive a reload.
4. Updates arrive on a 20 s poll (`project.js:444`).
5. Documents: the last save wins (`db.js:496`, `planner-docs.js:150`).
6. A removed member's open tab keeps cached data.
7. New: saves after removal or deletion resolve as success (`db.js:447`).
8. New: sign-out keeps workspace and document caches.

## Waiting on Brayden

- **Staging:** created (`nyleklkzwxglskfzcphc`, us-west-2), 6 secrets set, schema applied and
  checked against production (4 Dec 2026). Left for Brayden: confirm Email auth is on there, and run
  the test-account switch (docs/staging.md step 5). Then the e2e workflow can run (it reaches
  GitHub's default branch only when PR #5 merges; until then it runs on pull requests to `main`).
- **Decisions and approvals:**
  - D-01 (gate order), D-04 (ADR-003)
  - approve the baseline doc and the Word-export fixture
  - go-ahead for the quick security fixes (sign-out cache clearing, frame-busting)
  - D-02 decided 7 Dec 2026: no live document editing for now; documents stay as they are (autosave, last save wins); live editing (Tiptap + Yjs, the brief's recommendation) is the intended later step
  - later: D-03 (conflict rules and user-facing wording), D-05 (Pro), D-06 (JWT lifetime)

## Working rules for the gates

- One branch and one PR per gate. The PR lists the audit IDs, the tests proving each, the report link, and what's not done.
- Stop at every D-xx decision.
- Test titles carry the audit ID.
- When a gate fixes a baseline gap, remove that test's `test.fail()` marker; the report errors until you do.
- Never put document text, task text or personal data in logs or `client_events`.
- Free-plan Realtime limits (200 connections, 100 messages per second, 20 presence messages per
  second, 256 KB payloads) shape the message budget. Re-check Supabase's documentation before
  relying on them.
