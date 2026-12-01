# Releasing and deploying

## Branches

- `claude/festive-allen-tw9q27`: **GitHub Pages builds the live site from this branch**, at
  www.morisandbox.com (`CNAME`, added by Brayden). Whatever is pushed here goes live. Brayden
  sometimes commits here directly.
- **Branch protection** (since 1 Dec 2026): the ruleset "MORI Security" (id 28504113, active, no
  bypass) covers this branch, `main` and `demo/revamp`. It blocks deleting them and force pushes
  (history rewrites). Ordinary pushes and fast-forward deploys work as before; pull requests and
  status checks aren't required, so Brayden's direct edits on GitHub still work. If a push is
  rejected as non-fast-forward, merge (never rebase or force). Check it with
  `gh api repos/brayden-andersen/mori/rulesets/28504113`.
- `demo/revamp`: day-to-day development. It's pushed first, then fast-forwarded onto the Pages branch.
- `main`: updated by pull request (PR #4 merged demo/revamp at 5c05db5). It's behind the live site.
  The security review recommends switching Pages to build from a protected `main`.
- `collab/gate-<n>-<name>`: one branch and one PR per gate of the collab brief. Not deployed until merged.

## Deploy procedure

```bash
git push -u origin demo/revamp
```

```bash
git fetch origin claude/festive-allen-tw9q27
```

```bash
git merge-base --is-ancestor origin/claude/festive-allen-tw9q27 HEAD && echo fast-forward-ok
```

If that fails, Brayden added commits. Merge them into `demo/revamp` first
(`git merge --no-edit origin/claude/festive-allen-tw9q27`), re-run the checks, and push again.
Then:

```bash
git push origin demo/revamp:claude/festive-allen-tw9q27
```

Watch the runs until both finish, using the Monitor tool with `scripts/wait_for_runs.sh <sha> claude/festive-allen-tw9q27`:
- "pages build and deployment" (the site)
- "Checks" (`.github/workflows/checks.yml`: lint, validate, demo tests)

The live site can't be fetched from the sandbox, so the successful Pages run is the evidence. Say
that plainly in the report.

## Before every release

- **Cache tags:** bump `?v=N` on every page when CSS or JS changed, and update the README line ("Cache
  tags: every page loads … `?v=N`"). The i18n dictionaries take the same number automatically.
- **Dark CSS:** run `python3 tools/make_dark_css.py` after any colour or new-style change.
- **CSP:** run `python3 tools/set_csp.py` after editing an inline script (only 404.html has one) or
  the Supabase URL. It rewrites the `<meta>` policy on every page, with the inline script's hash.
- **Translations:** new English text gets Indonesian and Chinese (`references/i18n.md`), then
  `python3 tools/i18n/build.py`.
- `npm run check` passes.
- Look at the change in a browser (`references/testing.md`).

## Commit messages

End every commit with the two trailer lines this environment specifies (Co-Authored-By and the
Claude-Session URL). Never put a model name in committed files.

## Supabase-side releases

A database change needs `apply_migration` on production, which needs Brayden's approval each time.
Write the migration file in `supabase/migrations/` (timestamp, snake-case name), explain it in one
sentence, then call the tool. If the approval prompt times out, ask again. Afterwards, run
`get_advisors` (security) and fix anything new.

## Things only Brayden can do

- Supabase dashboard settings: providers, redirect URLs, JWT expiry, Realtime public access.
- GitHub settings: Pages source, branch protection, secrets, enforce HTTPS.
- Invites (README → "How to invite someone": a row in `public.invites`).
- Plan upgrades (D-05).
