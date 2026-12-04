# Architecture

The README's "Project structure" section has the full file list. This is the map you need to
change things safely.

## Pages (root `*.html`, served at clean addresses)

| Address | File | Guard (`<html data-auth>`) | Main script |
|---|---|---|---|
| `/` | index.html | none: signed-in visitors are sent to their start page | landing.js |
| `/onboarding` | onboarding.html | `onboarding` | onboarding.js |
| `/home` | home.html | `required` | home.js |
| `/projects` | projects.html | `required` | projects.js |
| `/project?id=…#tab` | project.html | `required` | project.js, planner-tools.js, planner-docs.js, mainframe.js, projectkit.js |
| `/network#explore·requests·messages·sent·member/<id>` | network.html | `required` | network.js |
| `/sprints` | sprints.html | `required` | sprints.js |
| `/directory` | directory.html | `required` | directory.js |
| `/subscription` | subscription.html | `required` | subscription.js |
| `/about`, `/partners`, `/legal`, `/contact`, `/toolkits` | public pages | none | public.js |
| anything else | 404.html | none (its inline script forwards `/page` → `page.html` if Pages missed it) | |

## Script load order and roles

Head, in order:
- `i18n.js` (language: hides the page until the dictionary loads for id/zh)
- `config.js` (Supabase URL and anon key, contact email; `config.staging.js` is served instead in staging test mode)
- `auth.js` (storage, session, theme, route guards, clean addresses, `Mori.href`, landing redirect)

Deferred: `data.js` (content lists), `state.js` (members, projects, tasks, network, settings sync),
`ui.js` (icons, esc, safeUrl, toast, modal, loader, avatar; the one date and money format:
`isoDay`, `dayLabel`, `rupiah`; use these rather than a new `toLocaleDateString` call), page scripts, `shell.js` (nav, menus,
account windows, footer, prerendering), `people.js` (profile window, Connections and Requests windows,
report and block), `motion.js`, `tour.js`.

Key modules:
- **db.js:** every Supabase call. `client()` loads the vendored `assets/vendor/supabase-2.58.0.js` lazily. It handles profiles, directory RPCs (`member_directory`, `find_member`), connections, messages (one Realtime channel per member for connections and messages), projects (`changeColumn` with an `updated_at` version check), docs (`saveDoc`, a plain update: last save wins), storage (avatars, cvs), blocks and reports.
- **state.js:** the app model. Remote mode when signed in with Supabase, local for guests and demo accounts. Projects, tasks (`changeTasks`, `addTask`, `updateTask`, `removeTask`, `moveTask`), settings (`saveSettings` → `profiles.prefs`), `applyPrefs`, `forgetPrivate` (on sign-out). Saves are closures re-applied to the latest row.
- **workspace.js:** a project's `workspace` jsonb, normalised by `normalize()`. Parts: layout, roles, finance, marketing, gtm, funding, metrics, interviews, canvas, ladder, launch, compliance, meetings. Plus `change(pid, part, fn)`, `docs.*`, `launch()` and `progress()`.
- **guestdb.js / sample.js:** the guest demo's in-browser data (sample members, three sample projects, requests and messages).

## Storage keys (localStorage, JSON)

- `mori.session`: the site session `{id, provider: google|guest|demo, name, email, onboarded…}`
- `mori.<uid>.*`: per-member caches (`settings`, `ws.<pid>`, `docs.<pid>`, `members`, `links`, `messages`, `projectsRemote`, `blocks`…)
- `mori.lang` (en | id | zh) and `mori.theme`, read before paint
- `sb-<ref>-auth-token`: the Supabase session

## Homepage (home.js)

- **Layout:** a fixed grid of panels.
  - Row one: "Continue where you left off" (projects with progress rings), and Today (date, a day timeline of meetings and tasks due, "Add a meeting").
  - Below: Needs your attention, Launch path, Your sprints, and more.
- **Meetings:** team meetings live in `workspace.meetings.items`; "just me" meetings in `settings.meetings`.
- **Opening ritual:** after sign-in, the welcome words rise under the nav (config in `BOOT`), about 2.5 s.

## Network (network.js + people.js)

- **Left nav** ("Manage my network"):
  - Discover, Messages and Sent requests are tabs.
  - Requests opens the Requests window (`data-requests`, `Mori.people.openRequests`). `#requests` opens it too.
  - Connections opens the Connections window.
- **Discover cards** (`[data-person]`): a click anywhere but the buttons opens the profile.

## Project planner

`project.html#<tool>`. The tools are listed in `planner-tools.js` (`TOOLS`): mainframe, tasks, gtm,
ladder, launch, compliance, people, docs, interviews, canvas, marketing, metrics, finance, funding,
programs, toolkits.
- **Mainframe** (mainframe.js) is a 4-column widget grid with an edit mode.
- **Documents** (planner-docs.js) use contenteditable plus `execCommand`, autosave 800 ms after typing, the `clean()` sanitiser, and a Word export (HTML saved as `.doc`).
- **Templates** come from `data.js` `planner.templates`. Legal ones carry `legal: true`, which adds the unofficial-translation notice in id and zh.
