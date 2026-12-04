---
name: mori-sandbox
description: >-
  Working knowledge for the MORI SandBox web app (www.morisandbox.com, repo brayden-andersen/mori) —
  its architecture, conventions, release and deploy procedure, Indonesian/Chinese translation
  pipeline, test suites, Supabase security rules, the collaboration-and-reliability brief with its
  gate status, and Brayden's preferences. Use this skill for ANY task in this repository, even small
  ones: UI or copy tweaks, new features, translations, deploys, checking whether something is live,
  Supabase or database questions, security reviews, tests, or continuing the collab brief gates. Use
  it even if the user never mentions the skill, because the site has many easy-to-break conventions
  (cache tags, CSP hashes, generated dark CSS, translation dictionaries, a production database guard,
  a deploy branch that isn't main).
---

# MORI SandBox

SandBox by MORI Group is a platform for Indonesia's aspiring and first-time founders: find people to
build with (the MORI Network), plan a startup (projects, the planner with its Mainframe and tools, a
launch path to a registered company), join two-week sprints, and work with vetted partners. It's an
invite-only prototype, built by Brayden Lim (founder; the user). He writes short, casual requests,
expects you to act on them end to end, and reads plain-language summaries, not jargon.

The site is plain HTML, CSS and JavaScript on `window.Mori`, served statically by GitHub Pages. The
backend is Supabase. There is no framework and no build step (except the planned, pinned editor
bundle in the collab brief). A guest demo runs entirely in the browser with sample data.

## Start of every task

1. `git status`, `git branch --show-current`, `git log --oneline -3`. Development happens on
   `demo/revamp`; gate work on `collab/gate-<n>-<name>` branches. Uncommitted changes from an earlier
   session are common: look before you overwrite.
2. If `CLAUDE.md` exists on the branch, follow it. Its ground rules are summarised below.
3. Read the reference file for the area you're touching (map at the end). The README is the
   long-form documentation of every feature; search it before inventing.

## Ground rules (why they exist)

- **Production Supabase is `ovchugvbujrqkowjalfx`.** Never apply a migration, run a script, or write
  data there without Brayden's explicit go-ahead in the conversation. Read-only checks (advisors,
  `SELECT` on catalogs) are fine when he asked for a review. Its migration history has drifted from
  `supabase/migrations/`, so `supabase db push` against production would re-apply old migrations.
- **Schema changes go through `apply_migration`** (it needs his approval; the prompt can time out, so
  ask again rather than switching to `execute_sql` for DDL). Staging first once it exists.
- **Every script/test that talks to Supabase refuses the production ref** (`tools/lib/env.mjs`, on the
  Gate 1 branch). Don't add a bypass.
- **Keys:** only the public anon key is in the repo. Service-role keys live in GitHub secrets and a
  git-ignored `.env`. Never paste or ask for keys in chat.
- **Ask before deleting** pages, tables, columns, migrations or data, and at every `D-xx` decision in
  the collab brief.
- **No pull requests unless asked** (the collab brief counts as asking: one PR per gate).
- **Never overwrite Brayden's own commits** on the Pages branch: he edits there directly (e.g. CNAME).
- **Don't put the user's email or other personal details into external requests.** It is published on
  the site's contact page with his approval; that's the only place it belongs.

## The change workflow

Most tasks follow this loop. Don't skip the derived-file and cache steps: they're the usual way a
release silently breaks.

1. **Understand and locate.** Grep for the copy or selector; read the surrounding code. Check class
   names are unused before adding one (`.ob-lang` already existed once and swallowed new styles).
2. **Edit.** Use Edit for small changes. For multi-file or multi-line patches, write a Python patch
   script to the scratchpad with Write and run it with `python3 -I`. Assert each `old` string
   occurs exactly once so a stale anchor fails loudly (template below). The environment's safety
   checker blocks heredoc-fed `python3 - <<EOF` and `( cmd & )` subshells, so use files and
   `run_in_background`.
3. **Regenerate what's derived:**
   - colours or new CSS → `python3 tools/make_dark_css.py` (writes `assets/css/dark.css`; hand
     tweaks go in `tools/dark-overrides.css`)
   - any inline `<script>` (only `404.html` has one) or Supabase host change → `python3 tools/set_csp.py`
   - new or changed English text → translations (see `references/i18n.md`); the site ships English,
     Bahasa Indonesia and Simplified Chinese, and untranslated text shows in English inside a
     translated page
4. **Bump cache tags** when any CSS or JS changed: every `*.html` loads assets with `?v=N`.
   `sed -i 's/?v=19"/?v=20"/g' *.html` (19 is current as of 4 Dec 2026), and update the number in the
   README's "Cache tags" line.
5. **Check:** `npm run check` (ESLint, html-validate, Playwright demo suite). Then look at the change in a
   real browser (`references/testing.md` has the patterns): screenshots of the affected screens in
   light and dark, at desktop and 360 px, and in Indonesian if text changed. Fix what you see before
   reporting.
6. **Commit** with the trailers this environment asks for (Co-Authored-By and Claude-Session lines),
   never a model name in files. Push `demo/revamp`.
7. **Deploy** (standing instruction: deploy automatically once checks pass). See
   `references/deploy.md`. Fast-forward the Pages branch, merging Brayden's commits first if the
   branch moved, then watch the "pages build and deployment" and "Checks" runs to completion.
8. **Report** briefly: what changed, what you verified, anything he must do, anything not done.

Patch-script template (save as e.g. `scratchpad/p_change.py`, run `python3 -I` on it):

```python
import pathlib, sys
R = pathlib.Path("/home/user/mori")
def patch(rel, pairs):
    p = R / rel; s = p.read_text()
    for a, b in pairs:
        if s.count(a) != 1: sys.exit(f"{rel}: {s.count(a)} x {a[:70]!r}")
        s = s.replace(a, b)
    p.write_text(s)
patch("assets/js/shell.js", [("old exact text", "new text")])
print("ok")
```

## Conventions that keep the site coherent

- **Code:** each script is an IIFE adding to `window.Mori` (`Mori.ui`, `Mori.state`, `Mori.workspace`,
  `Mori.db`, `Mori.auth`, `Mori.people`, `Mori.i18n`…). Content lists live in `assets/js/data.js`. The
  nav, account menu, settings/profile/notification windows and footer come from `assets/js/shell.js`.
  Escape everything rendered into HTML with `Mori.ui.esc`, and pass member URLs through
  `Mori.ui.safeUrl` (https/mailto only).
- **Addresses are clean:** link to `home`, `projects`, `project?id=…`, `network#messages`, and `./`
  for the landing page, never `*.html`. Script navigations go through `Mori.href(url)` (it adds
  `.html` back when the site is opened from disk). `auth.js` tidies old `.html` addresses.
- **Look:** monotone greys. Red is only for meaning: logo, red hero words, *Mainframe* label, unread
  dots, overdue, errors, delete. Container icons on homepage panels and Mainframe widgets are dark
  cherry (`--cherry`). Icon tiles and progress rings use ink (`var(--ink)`: black in light mode, white
  in dark). No gradient bars or playful accent colours.
- **Copy:** plain, warm British-leaning English ("organisation", curly quotes ’ “ ”). The product is
  "SandBox"; the network is "MORI Network"; the label is "Prototype · Invite only" (never "demo" for
  the real product). Legal text is guidance, not advice; translated legal text carries the
  unofficial-translation notice.
- **Accessibility and motion:** keyboard reachable, visible focus rings (global `:focus-visible`
  rule), 44 px targets on touch, polite live regions for counts, dialogs restore focus. UI motion
  ≤200 ms, except the homepage opening ritual (about 2.5 s, as Brayden originally specified).
- **Data:** members' data is in Supabase. Guests use `guestdb.js`/`sample.js` in the browser, and
  file:// "demo accounts" keep everything local. Personal settings sync through `profiles.prefs`.

## Things that have bitten before

- The live site and github.io are **not reachable from this sandbox** (the proxy blocks them). Prove
  a deploy through the GitHub Actions runs API instead, and say so.
- Background servers started with `run_in_background` get killed after their time limit. Restart one
  if a browser check fails with connection refused.
- `Mori.workspace` loads only on the project page. `Mori.state` is everywhere.
- `db.changeColumn` returns `null` when the project can't be read (removed member, deleted project),
  and today the callers treat that as a successful save. Don't rely on "saved" meaning saved.
- The guest demo seeds sample people, projects and requests. Tests and screenshots should start it
  with `Mori.auth.startGuest()` or the landing page's `#heroAuth [data-guest]` button.
- `splitWords()` on the homepage greeting translates before splitting. Any new word-by-word
  animation must do the same, or translations break.
- Translation patterns with little fixed text ("{1} to {2}") once mangled ordinary sentences. The
  engine now only fills short patterns with name- or date-like values; keep new patterns specific.
- Reading layout (`getBoundingClientRect`, `offsetWidth`) in the middle of a page's scripts lays the
  page out twice. Measure in `requestAnimationFrame` (see `mountNav`, landing `measure`).
- A save must never report success when nothing was saved: `db.changeColumn`/`saveDoc` return `null`
  when the row can't be read, and `state.commit`, `workspace.change` and `docs.save` turn that into a
  `project-gone`/`doc-gone` error. Keep that when adding save paths; wrap new saves in `S.retrying`.
- Sign-out paths must call `Mori.auth.clearSession({ forget: true })` so a member's cached data leaves
  the browser; plain `clearSession()` is for an expired sign-in (the same member comes back).

## Brayden's preferences (learned)

- Deploy automatically after checks pass; tell him it's live, with the run results.
- For larger redesigns he asks to see a plan first: show it, wait for approval, then build.
- He likes concrete before/after explanations ("what you'll see now"), short and scannable.
- New user-facing text must exist in Indonesian and Chinese too. Names stay untranslated.
- Security and access stay tight: invite-only sign-in, 18+, Google sign-in only in production.
- He tests on the real site in light and dark mode and on his phone. Check both themes and 360 px.

## Where to look next

| Working on | Read |
|---|---|
| Any page or script; how data flows; storage keys | `references/architecture.md` |
| Releasing, deploying, cache tags, CSP, checking runs | `references/deploy.md` |
| Text, translations, the i18n engine | `references/i18n.md` |
| Tests, browser checks, screenshots, accessibility scans | `references/testing.md` |
| Supabase, RLS, migrations, security reviews | `references/supabase-security.md` |
| The collaboration and reliability brief, gates, decisions | `references/collab-brief.md` |
| Why something is the way it is (release history, decisions) | `references/history.md` |

Helper scripts in `scripts/` (run from the repo root):
- `scripts/i18n_cover.mjs <lang> <port>`: lists English still showing on the main pages in `id` or
  `zh` (needs `npm run serve`, or `PORT=… node tests/serve.mjs`, running).
- `scripts/add_translations.py <file.tsv>`: adds `English<TAB>Indonesian<TAB>Chinese` lines to
  `tools/i18n/translations.json`. Then run `python3 tools/i18n/build.py`.
- `scripts/wait_for_runs.sh <sha> [branch]`: prints the GitHub Actions runs for a commit until all
  finish. Use it with the Monitor tool after a deploy.
