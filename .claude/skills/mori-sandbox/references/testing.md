# Testing and checking

## Committed suites (`npm run check` = lint + html-validate + Playwright)

- `tests/demo.spec.mjs`: 10 tests against the **guest demo**, with every request to Supabase aborted.
  They cover:
  - the demo and its reset, plus clean addresses and the landing redirect
  - 18+ sign-up
  - a deep link surviving sign-in
  - dialog focus return
  - keyboard menus, the Language shortcut, and switching to id and back
  - Projects and Discover filters
  - no sideways scroll at 360 px
  - no "coming soon"
  - hostile text staying text under the CSP
- `tests/guard.spec.mjs` (Gate 1 branch): every Supabase script refuses the production ref.
- `tests/docs-fixture.spec.mjs` (Gate 1 branch): a document with every format round-trips through the
  editor, and its Word export equals `tests/e2e/fixtures/docs/all-formats.export.html`.
- `tests/e2e/*`: the authenticated suite on **staging** only (54 tests over Chromium desktop, WebKit
  desktop and a Chromium phone; green since 4 Dec 2026). Locally it needs `.env` with the staging
  secrets, which this sandbox doesn't have: **run it in CI** by pushing to `collab/gate-1-baseline`
  (the e2e-staging workflow runs on pull requests to `main`; `gh api -X POST
  repos/brayden-andersen/mori/actions/runs/<id>/rerun` repeats a run; a new push cancels a queued
  one). Read results from the job log (`gh api .../actions/jobs/<id>/logs`): artifacts are on a blob
  host this sandbox can't reach. Lessons from the first runs:
  - wait for what you check: `Mori.state.project(id)` before editing, `waitForSynced(page)` before
    reading the workspace (it loads after the tasks)
  - `page.goto` to the same address with a different `#` doesn't reload; `openProject` reloads then
  - reuse sessions (`api()` reads `.auth/<member>.json`): signing in per test hits Auth's rate limit
  - each browser project runs in parallel: give each its own test members (`network.spec.mjs` PAIRS)
  - a sync timeout names the open requests; requests a navigation abandoned aren't counted
- Run with `npm test -- --trace off` unless traces are wanted. The local server is
  `tests/serve.mjs` (`PORT=…`): it serves `/home` → home.html, 404.html for misses, and with
  `MORI_ENV=staging` the staging config.

## Ad-hoc browser checks (Playwright from Node)

Chromium is pre-installed, so `import { chromium } from "@playwright/test"` works from inside the
repo. Run a server in the background first:

```bash
PORT=4182 node tests/serve.mjs
```

(start it with `run_in_background`, then wait with `until curl -s -o /dev/null http://127.0.0.1:4182/index.html; do :; done`)

Useful starts inside a page:
- **Guest demo:** go to `/`, then `page.evaluate(() => Mori.auth.startGuest())`, or click `#heroAuth [data-guest]`.
- **A fresh, not-onboarded demo account:**
  `Mori.auth.markSignedIn(); Mori.auth.completeSignIn({ provider: "demo", name: "Ayu Lestari", email: "ayu@example.com" }, { onboarded: false })`, then go to `/onboarding`.
- **Language:** `ctx.addInitScript(() => localStorage.setItem("mori.lang", JSON.stringify("id")))`.
- **Theme:** `localStorage.setItem("mori.theme", JSON.stringify("dark"))`.
- **State without clicking:** `Mori.state.createProject(…)` (async in remote mode), `Mori.state.addTask(pid, text).saved`,
  `Mori.state.updateProject(pid, patch).saved`, `Mori.workspace.change(pid, part, fn)` (project page only).

Screenshots:
- Use `deviceScaleFactor: 2` for images Brayden will see, 1 for your own checks.
- Show both themes; `clip` to the element in question.
- Read the PNG with the Read tool to look at it yourself before claiming it looks right.

Phone overflow check:

```js
await page.evaluate(() => document.documentElement.scrollWidth) // must be ≤ 360 at width 360
```

## Accessibility (axe)

The audit standard is: no serious or critical axe violations on every page, in light and dark,
desktop, plus 44 px touch targets, a keyboard pass and 200% zoom. To run axe, load `axe-core`
(`npm i --no-save axe-core`, or a copy in the scratchpad), `page.addScriptTag({ content })`, then
`axe.run(document, { runOnly: { type: "tag", values: ["wcag2a","wcag2aa","wcag21a","wcag21aa","best-practice"] } })`,
and keep impact `serious` or `critical`. Run it for each language too when text changes.

## Translation coverage

`node .claude/skills/mori-sandbox/scripts/i18n_cover.mjs id 4182` (and `zh`). It visits the public
pages, the guest demo pages, every planner tool, the settings tabs, the profile and onboarding, and
prints visible English. Loanwords are expected leftovers.

## Supabase checks

- `npm run rls-check` (Gate 1 branch): two-member RLS probe, staging only.
- Production: read-only advisors and catalog `SELECT`s, only when Brayden asked for a security review.
  See `supabase-security.md`.
