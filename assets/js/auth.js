/* ==========================================================================
   Mori: Sandbox — storage, session and route guard
   --------------------------------------------------------------------------
   Loaded synchronously in <head> (not deferred) so that:
     • signed-out visitors leave app pages before they paint
     • members who haven't answered the sign-up questions go to onboarding
     • the sign-in loading screen shows instantly when Google redirects back
     • motion / background preferences apply before first paint
   Pages opt in with <html data-auth="required"> or <html data-auth="onboarding">.
   ========================================================================== */
(function () {
  "use strict";

  const Mori = (window.Mori = window.Mori || {});
  const root = document.documentElement;
  root.classList.add("js");

  /* ---------- Never inside another site's frame ----------
     GitHub Pages can't send the header that forbids framing, so the page checks for itself:
     inside another site's frame it hides and asks to be the whole window (stops clickjacking,
     where a hidden SandBox page is laid over another site's buttons). */
  (function refuseFraming() {
    let framed;
    try { framed = window.top !== window.self && window.top.location.origin !== location.origin; } catch (e) { framed = true; }
    if (!framed) return;
    root.style.setProperty("display", "none", "important");
    try { window.top.location.replace(location.href); } catch (e) { /* the frame's sandbox forbids it: the page stays hidden */ }
  })();

  /* ---------- Storage: localStorage + parsed-value cache + memory fallback ---------- */
  const memory = {};
  const cache = new Map();
  const persistent = (() => {
    try {
      localStorage.setItem("__mori_probe", "1");
      localStorage.removeItem("__mori_probe");
      return true;
    } catch (e) {
      return false;
    }
  })();
  const ls = (fn) => { if (!persistent) return null; try { return fn(); } catch (e) { return null; } };

  Mori.store = {
    persistent,
    read(key, fallback) {
      if (cache.has(key)) return cache.get(key);
      const raw = persistent ? ls(() => localStorage.getItem(key)) : memory[key];
      if (raw == null) return fallback;
      try {
        const value = JSON.parse(raw);
        cache.set(key, value);
        return value;
      } catch (e) {
        return fallback;
      }
    },
    write(key, value) {
      const raw = JSON.stringify(value);
      cache.set(key, JSON.parse(raw));
      if (persistent) ls(() => localStorage.setItem(key, raw));
      else memory[key] = raw;
    },
    remove(key) {
      cache.delete(key);
      if (persistent) ls(() => localStorage.removeItem(key));
      delete memory[key];
    },
    /** Key scoped to the signed-in member, e.g. "mori.<id>.settings" */
    userKey(name) {
      const s = Mori.auth.session();
      return `mori.${s ? s.id : "guest"}.${name}`;
    },
    /** Remove everything stored for the signed-in member (keeps the session). */
    clearUser() {
      const prefix = Mori.store.userKey("");
      [...cache.keys(), ...Object.keys(memory)].forEach((k) => { if (k.startsWith(prefix)) Mori.store.remove(k); });
      ls(() => {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) localStorage.removeItem(k);
        }
      });
    },
  };
  // Another tab changed storage: drop the stale parsed copy.
  window.addEventListener("storage", (e) => { if (e.key) cache.delete(e.key); else cache.clear(); });

  /* ---------- Session ---------- */
  const SESSION_KEY = "mori.session.v1";
  const SIGNED_IN_KEY = "mori.justSignedIn"; // set by sign-in, onboarding and the guest demo; the homepage's opening plays once on it
  const VISIT_KEY = "mori.inVisit";
  const ACCOUNTS_KEY = "mori.accounts.v1";
  const PENDING_DRAFT_KEY = "mori.pendingOnboardingDraft";
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // Google members are Supabase users with UUID ids. A "google" session with any
  // other id comes from the earlier direct-Google sign-in and has no Supabase
  // account behind it: sign it out, but keep its onboarding answers for next time.
  (function retireLegacySession() {
    const old = Mori.store.read(SESSION_KEY, null);
    if (!old || old.provider !== "google" || UUID.test(old.id)) return;
    const draft = Mori.store.read(`mori.${old.id}.onboardingDraft`, null);
    if (draft) Mori.store.write(PENDING_DRAFT_KEY, draft);
    Mori.store.remove(SESSION_KEY);
  })();
  /* ---------- Clean addresses ----------
     Pages are linked without ".html" (/home, /projects; the landing page is the site root). GitHub
     Pages serves home for /home, and 404.html sends anything it misses on to the .html file.
     An address that still says .html (an old bookmark) is tidied in the address bar. Opened straight
     from disk (file://), links and redirects get their .html back, since there's no server to add it. */
  const PAGES = ["onboarding", "home", "projects", "project", "network", "sprints", "directory", "subscription", "partners", "legal", "about", "contact", "toolkits"];
  const APP_PAGES = ["home", "projects", "project", "network", "sprints", "directory", "subscription"];
  const FILE = location.protocol === "file:";
  /** A page address without its .html ending (an old ?next= of home.html#x becomes home#x). */
  const bare = (url) => String(url || "").replace(/^(\.\/)?index\.html/, "./").replace(/^([a-z]+)\.html/, "$1");
  /** The address to go to: as written, or with ".html" when opened from disk. */
  const href = (url) => {
    if (!FILE) return url;
    const m = /^(\.\/|[a-z]+)?([?#].*)?$/.exec(String(url || ""));
    if (!m) return url;
    const page = !m[1] || m[1] === "./" ? "index" : m[1];
    return page === "index" || PAGES.includes(page) ? page + ".html" + (m[2] || "") : url;
  };
  Mori.href = href;
  if (FILE) {
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.target === "_blank") return;
      const raw = a.getAttribute("href");
      const fixed = href(raw);
      if (fixed !== raw) a.setAttribute("href", fixed);
    }, true);
  } else if (/\.html$/.test(location.pathname) && !/\/404\.html$/.test(location.pathname)) {
    history.replaceState(history.state, "", location.pathname.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "") + location.search + location.hash);
  }
  const params = new URLSearchParams(location.search);
  /** This page's name: "home", "project", "index" for the landing page. */
  const pageName = () => (location.pathname.split("/").pop() || "").replace(/\.html$/, "") || "index";
  const isAppPage = (url) => APP_PAGES.includes(bare(url).split(/[?#]/)[0]);
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "member";
  const leave = (url) => {
    Mori.redirecting = true;
    root.style.visibility = "hidden";
    location.replace(href(url));
  };

  Mori.auth = {
    APP_PAGES,
    isAppPage,
    page: pageName,
    PENDING_DRAFT_KEY,
    isUuid: (id) => UUID.test(String(id || "")),

    session() { return Mori.store.read(SESSION_KEY, null); },
    isSignedIn() { return !!Mori.auth.session(); },
    /** Exploring the demo as a guest: a sample founder, with sample data kept in this browser (guestdb.js). */
    isGuest() { const s = Mori.auth.session(); return !!(s && s.provider === "guest"); },
    /** Open the app as a guest, without an account. */
    startGuest() { Mori.auth.markSignedIn(); return Mori.auth.completeSignIn({ provider: "guest", name: "Guest" }, { onboarded: true }); },
    /** Someone has just signed in (or finished sign-up): the next homepage plays its short opening. */
    markSignedIn() { try { sessionStorage.setItem(SIGNED_IN_KEY, "1"); } catch (e) { /* storage blocked */ } },

    /** Merge changes into the current session (e.g. a new name, onboarding done). */
    updateSession(patch) {
      const s = Mori.auth.session();
      if (!s) return null;
      const next = Object.assign({}, s, patch);
      Mori.store.write(SESSION_KEY, next);
      if (next.onboarded) {
        const accounts = Mori.store.read(ACCOUNTS_KEY, {});
        accounts[s.id] = Object.assign({}, accounts[s.id], { onboarded: true });
        Mori.store.write(ACCOUNTS_KEY, accounts);
      }
      return next;
    },

    /** Same-site app page from ?next=, else the fallback (or home). */
    nextUrl(fallback) {
      const next = params.get("next");
      if (next && isAppPage(next)) return bare(next);
      return isAppPage(fallback) ? bare(fallback) : "home";
    },

    /** Start page chosen in Settings → Preferences. */
    startPage(session) {
      const s = session || Mori.auth.session();
      const st = s ? Mori.store.read(`mori.${s.id}.settings`, {}) : {};
      return st && isAppPage(st.startPage) ? bare(st.startPage) : "home"; // older settings say "home"
    },

    /** Where a member goes right after signing in. */
    landingUrl(session) {
      const s = session || Mori.auth.session();
      if (s && !s.onboarded) {
        const next = params.get("next");
        return "onboarding" + (next ? "?next=" + encodeURIComponent(next) : "");
      }
      return Mori.auth.nextUrl(Mori.auth.startPage(s));
    },

    /**
     * Create the session. `profile` is a Supabase user ({ id, name, email, picture })
     * or the demo form ({ name, email }); `onboarded` says whether the sign-up
     * questions are answered (from the database, or remembered for demo accounts).
     */
    completeSignIn(profile, opts = {}) {
      const provider = profile.provider === "google" ? "google" : profile.provider === "guest" ? "guest" : "demo";
      const id = provider === "google" ? profile.id : provider === "guest" ? "guest" : "demo_" + slug(profile.email || profile.name);
      const accounts = Mori.store.read(ACCOUNTS_KEY, {});
      const known = accounts[id];
      accounts[id] = Object.assign({ joinedAt: Date.now() }, known);
      const onboarded = typeof opts.onboarded === "boolean" ? opts.onboarded : !!accounts[id].onboarded;
      accounts[id].onboarded = onboarded;
      Mori.store.write(ACCOUNTS_KEY, accounts);

      const name = String(profile.name || "").trim() || "Member";
      const session = {
        id,
        provider,
        name,
        givenName: name.split(/\s+/)[0],
        email: profile.email || "",
        picture: profile.picture || "",
        onboarded,
        isNew: !onboarded,
        signedInAt: Date.now(),
      };
      Mori.store.write(SESSION_KEY, session);
      return session;
    },

    /**
     * Forget the local session (Supabase sign-out is handled by db.js). Signing out on purpose
     * ({ forget: true }) also clears what this browser kept for a member: cached projects,
     * documents, messages, other members' details and settings (they sync back at the next
     * sign-in). Demo accounts keep theirs: this browser holds their only copy.
     */
    clearSession({ forget = false } = {}) {
      const s = Mori.auth.session();
      if (forget && s && s.provider === "google") {
        Mori.store.clearUser();
        const accounts = Mori.store.read(ACCOUNTS_KEY, {});
        if (accounts[s.id]) { delete accounts[s.id]; Mori.store.write(ACCOUNTS_KEY, accounts); }
      }
      Mori.store.remove(SESSION_KEY);
      if (forget) try { [SIGNED_IN_KEY, VISIT_KEY].forEach((k) => sessionStorage.removeItem(k)); } catch (e) { /* storage blocked */ }
    },

    /** Redirect visitors who shouldn't be on this page yet. */
    guard(kind) {
      let s = Mori.auth.session();
      if (!s && !persistent) {
        // Storage is blocked (private window, sandboxed preview…): keep the concept usable.
        s = Mori.auth.completeSignIn({ provider: "demo", name: "Guest" }, { onboarded: true });
      }
      const here = pageName();
      if (!s) {
        // Onboarding isn't a ?next= target, but asking to sign in still makes sense there.
        const next = APP_PAGES.includes(here) ? here + location.search + location.hash : here === "onboarding" ? "home" : "";
        leave("./" + (next ? "?next=" + encodeURIComponent(next) : ""));
        return false;
      }
      if (kind === "required" && !s.onboarded) {
        leave("onboarding?next=" + encodeURIComponent(here + location.search + location.hash));
        return false;
      }
      if (kind === "onboarding" && s.onboarded && !params.has("edit")) {
        leave(Mori.auth.nextUrl(Mori.auth.startPage(s)));
        return false;
      }
      return true;
    },
  };

  /* ---------- Before first paint ---------- */
  // Light or dark, as chosen with the nav toggle (this browser, every account).
  const applyTheme = () => {
    const dark = Mori.store.read("mori.theme", "light") === "dark";
    if (dark === (root.getAttribute("data-theme") === "dark")) return;
    // Changed elsewhere (another tab, a page restored from history): switch in one frame.
    root.classList.add("theme-instant");
    if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-instant")));
  };
  applyTheme();
  window.addEventListener("storage", (e) => { if (e.key === "mori.theme") applyTheme(); }); // the store has already dropped its cached copy

  /* The background aura is an image (one per theme, wide or tall screens).
     Ask for this page's one now, before the stylesheet does; once the page is
     idle, fetch and decode the other theme's, so switching is instant. */
  const auraUrl = (theme) => `assets/img/aura-${theme}-${window.matchMedia("(max-aspect-ratio: 4/5)").matches ? "tall" : "wide"}.webp`;
  const auraReady = {};
  /** Resolves once the theme's background image is decoded (or after `wait` ms, whichever comes first). */
  Mori.warmAura = (theme, wait = 0) => {
    const url = auraUrl(theme);
    if (!auraReady[url]) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      auraReady[url] = (img.decode ? img.decode() : Promise.resolve()).catch(() => {});
    }
    return wait ? Promise.race([auraReady[url], new Promise((r) => setTimeout(r, wait))]) : auraReady[url];
  };
  try {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = auraUrl(root.getAttribute("data-theme") === "dark" ? "dark" : "light");
    link.setAttribute("fetchpriority", "high");
    document.head.appendChild(link);
  } catch (e) { /* the stylesheet will ask for it */ }
  // The other theme's image is 230–400 KB and most visits never switch. A computer on a good
  // connection fetches it once the page is idle; a phone, or anyone saving data, only when they
  // reach for the light/dark switch (setTheme waits up to 0.35 s for it).
  const otherTheme = () => (root.getAttribute("data-theme") === "dark" ? "light" : "dark");
  const reach = (e) => { if (e.target.closest && e.target.closest("[data-theme-toggle]")) Mori.warmAura(otherTheme()); };
  ["pointerover", "pointerdown", "focusin"].forEach((type) => document.addEventListener(type, reach, { passive: true }));
  window.addEventListener("load", () => {
    const c = navigator.connection || {};
    if (c.saveData || /(^|-)[23]g$/.test(c.effectiveType || "") || window.matchMedia("(hover: none), (max-width: 760px)").matches) return;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    idle(() => Mori.warmAura(otherTheme()));
  }, { once: true });
  window.addEventListener("pageshow", applyTheme);
  document.addEventListener("prerenderingchange", applyTheme);
  const s = Mori.auth.session();
  let motion = "system";
  if (s) {
    const st = Mori.store.read(`mori.${s.id}.settings`, {}) || {};
    if (st.motion === "reduced" || st.motion === "full") root.setAttribute("data-motion", st.motion);
    motion = st.motion || "system";
  }

  /* The homepage's opening: only on the first homepage right after signing in
     (sign-in, the end of onboarding and the guest demo set a flag), never on a
     reload. About 2.5 s: the welcome fades in at the centre, then glides up
     while everything else rises into place (home.js). */
  const session = (fn) => { try { return fn(); } catch (e) { return null; } };
  if (s && s.onboarded && root.getAttribute("data-auth") === "required") {
    const justIn = session(() => sessionStorage.getItem(SIGNED_IN_KEY)) === "1";
    const calm = motion === "reduced" || (motion !== "full" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (pageName() === "home" && justIn && !calm && !document.prerendering) root.classList.add("boot");
    if (justIn && !document.prerendering) session(() => sessionStorage.removeItem(SIGNED_IN_KEY)); // the first app page uses it up
    session(() => sessionStorage.setItem(VISIT_KEY, "1"));
  }
  /* Reserve the nav's height before the first paint. The nav (and a guest's
     demo bar) is drawn by shell.js after the page has painted, so without
     this the page would jump down when it appears. ui.js remembers the
     height it measured for this width; until then the CSS has estimates. */
  if (s && s.provider === "guest") root.classList.add("is-guest");
  session(() => {
    const seen = JSON.parse(localStorage.getItem("mori.navH") || "{}");
    const h = seen[(s && s.provider === "guest" ? "g" : "m") + window.innerWidth];
    if (h && root.getAttribute("data-auth") === "required") root.style.setProperty("--navH", h + "px");
  });

  // Google is redirecting back: show the sign-in screen, not the landing page.
  // ?code= alone: Supabase fell back to its Site URL (the site root) instead of ?auth=callback.
  if (params.get("auth") === "callback" || (params.has("code") && pageName() === "index")) root.classList.add("is-signing-in");

  // The browser skips a page-change animation when it can't run it (for
  // example, the page was already showing). That's fine, but unhandled it
  // logs an error, so the skip is acknowledged here.
  const quietTransition = (e) => {
    const vt = e.viewTransition;
    if (!vt) return;
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach((p) => { if (p && p.catch) p.catch(() => {}); });
  };
  window.addEventListener("pageswap", quietTransition);
  window.addEventListener("pagereveal", quietTransition);

  const kind = root.getAttribute("data-auth");
  if (kind) {
    Mori.auth.guard(kind);
    /* A member's page never stays on screen for someone else: signing out (or into another
       account) in another tab, or coming back to this page with the Back button after signing
       out, loads it again, and the guard above sends the visitor on. */
    const shownTo = (Mori.auth.session() || {}).id || null;
    const recheck = () => { if (((Mori.auth.session() || {}).id || null) !== shownTo) location.reload(); };
    window.addEventListener("storage", (e) => { if (e.key === SESSION_KEY || e.key === null) recheck(); });
    window.addEventListener("pageshow", (e) => { if (e.persisted) recheck(); });
  }
  // The landing page, for someone already signed in on this browser: straight to their homepage
  // (or wherever ?next= points). Not while Google is returning, or just after signing out.
  else if (pageName() === "index" && Mori.auth.isSignedIn() && !params.has("code") && !params.has("signedout") && params.get("auth") !== "callback") {
    leave(Mori.auth.landingUrl());
  }
})();
