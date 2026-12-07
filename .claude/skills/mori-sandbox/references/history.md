# History and decisions

Why things are the way they are, oldest first. Commit hashes are on `demo/revamp` / the Pages branch.

## Foundations (early November 2026)

- **Brand:** black MORI 森 mark (red in the logo), "SandBox" name, aura background (pre-rendered
  WebP images, `tools/make_aura.py`), dark mode with a nav toggle and a 0.5 s cross-fade.
- **Supabase:** Google sign-in, profiles (18+, specialty, cover), member directory and connections,
  messages with Realtime, projects with co-founders, workspace and documents, preference sync,
  invisible mode.
- **Planner:** Mainframe widget grid (4 columns, edit mode), business tools, launch path, compliance
  tracker, program navigator, sprints and lobbies, partner directory, subscription ladder (placeholder
  prices), site and project tours.

## The audit milestones (M0–M6)

- **M1:** invite-only sign-in; a guest demo with labelled sample data and a reset; footer pages.
- **M2–M4:** onboarding and homepage; launch path (A1) and sprints (A2); profile addresses and order;
  partners; program navigator and compliance tracker.
- **M5:**
  - navigation and interaction: disclosure menus, toasts only for success, motion ≤200 ms
  - accessibility: axe clean, contrast, 44 px targets
  - security: two-account RLS script, innerHTML audit, CSP, definer comments
  - phones and performance
- **M6:** ESLint, html-validate, the 10-test Playwright demo suite, README, cache tags.

## Releases in this working session (Nov 2026)

- **Open Google sign-in with launch-standard safeguards** (32b8d7c). 18+ with date of birth required;
  block and report members. *Then Brayden reversed it:* back to **invite-only**, labelled
  "Prototype · Invite only" (17a97b4). He wants to add people by email himself (README: "How to invite
  someone").
- **Opening ritual:** welcome words rise under the nav. He said the animation should match "the
  original request for duration", so about 2.5 s, not 0.5 s (f18c82a).
- **Monotone redesign** (e0cc786):
  - greys only, no gradient bar on the active nav item, no vibrant accents
  - grey "All projects"-style links
  - dark cherry container icons (his request)
  - a homepage grid: projects on the left, an Apple-widget-like Today calendar with meetings on the right
  - He approved a plan first ("show me a planned layout before you execute it"). Google Calendar sync was deferred to a later version.
- **Custom domain** www.morisandbox.com (CNAME by Brayden); the 404 page finds the site root (5c05db5).
  PR #4 merged demo/revamp into main at this point.
- **Languages** (f48c2ee): English, Bahasa Indonesia, Simplified Chinese.
  - Account → Language shortcut; Preferences row above Motion effects; picker at sign-up.
  - The whole site is translated, including legal text (marked unofficial) and the guest demo's
    sample content (names kept).
  - About 2,460 phrases, written by Claude and not yet reviewed by a native speaker.
- **Eight tweaks** (0bf6856):
  - signed-in visitors skip the landing page
  - black/white (ink) icon tiles and progress rings
  - a Discover card opens the profile anywhere but its buttons
  - Requests opens a window
  - the Account menu header opens your profile
  - no nav chevron on hover (kept for keyboard and touch)
  - clean URLs without `.html`, with 404 forwarding and file:// support
- **Collab brief, Gate 1 plus a security review** (a17881c, draft PR #5). No production changes.
- **D-02 deferred** (7 Dec 2026). Asked how close documents are to Google Docs, Brayden chose to keep the
  simpler current editor while SandBox is a prototype ("we can keep things as is"), with live editing
  intended later. Same day: an audit report of the staging tests as a Claude Doc ("SandBox E2E Test
  Report"), 3 more green runs, and fixes to the test report tool (audit IDs, region, tested commit).
- **Staging and the first real test runs** (4 Dec 2026, release 19). Staging created by Brayden;
  schema applied (18 migrations) and checked against production; e2e suite run on real members until
  54/54 green, repeated. Site fixes from it: saves never report success when nothing was saved
  (project deleted or member removed → "This project isn’t available any more", caches dropped);
  editing a deleted task is reported; a deleted document's late edit is refused, text kept; dropped
  connections retried 3 times; closing the tab mid-save asks. Not done (decisions or gates): live
  project updates (Gate 3), document conflicts (Gate 2, D-02/D-03), a crash-proof outbox (Gate 4).
- **Fluidity, security and redundancy pass** (release 18, 1 Dec 2026). He asked for "the golden
  standard for security and user privacy", nothing sluggish, and no redundancies. Client side only:
  - sign-out clears all of a member's cached data; cross-tab sign-out and Back after sign-out reload
    the page through the guard; frame protection; `referrer: same-origin` on every page
  - phones fetch the other theme's aura only when someone reaches for the switch
  - no forced layouts while loading (nav pill, landing ladder and scenes, list entrances); i18n
    lookups memoised; the homepage clock skips hidden tabs; windows open in 0.4 s instead of 0.5
  - one date and rupiah format (`Mori.ui.isoDay`, `dayLabel`, `rupiah`): English dates are "18 Nov"
    everywhere (the planner used to say "Nov 18"); network.js reuses people.js's labels
  - removed dead code: the old hero product-preview CSS, the drafts' news feed, the tour's simulated
    chat CSS, `ui.squareImage`
  - Considered and skipped: a service worker (start-up cost on phones about cancels the gain), lazy
    `dark.css` (risk of a light flash for dark-mode members). The biggest remaining wait for real
    members is the database in Ohio (README, "Speed on the server side").

## Standing instructions from Brayden

- "Automatically deploy your changes from now on" (after checks pass).
- His email may be published as the contact address (config.js `contactEmail`, contact and legal
  pages).
- Don't call the real product a "demo"; it's a prototype, invite only.
- Keep it presentable: monotone, few colours, red only for meaning.
