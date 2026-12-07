/* ==========================================================================
   Mori: Sandbox — people (shared by every signed-in page)
   --------------------------------------------------------------------------
   The member profile window, the Connections window, and the connection
   actions behind them. Markup hooks (delegated):
     data-view="<id>"        open a member's profile
     data-connect / data-accept / data-ignore / data-withdraw / data-remove="<id>"
     data-message="<id>"     open the conversation with a connection
     data-member-cv="<id>"   open a connection's CV
     data-connections        open the Connections window
     data-requests           open the Requests window (connection requests waiting for you)
     data-person="<id>"      a card: a click anywhere but its buttons and links opens the profile
     data-copy-profile="<id>" copy the address of a member's profile
     data-report / data-block="<id>"  report or block a member (Settings → Privacy unblocks)
   Every profile has an address, network#member/<id> (profileUrl). It
   opens the same window, built from what member_directory() and
   find_member() return, so invisible and connections-only profiles stay as
   private as they are.
   Rows inside .req (the Requests tab) are animated by network.js instead.
   ========================================================================== */
(function () {
  "use strict";
  const Mori = window.Mori;
  if (Mori.redirecting) return;

  const { $, esc, icon, avatar, ago, toast, roleChip, createModal, loader } = Mori.ui;
  const S = Mori.state;
  const D = Mori.data;
  const N = S.network;
  const HUES = ["orange", "blue", "purple"];
  const LINK_TYPES = Object.fromEntries(D.linkTypes.map((t) => [t.id, t]));

  const first = (name) => String(name || "").split(/\s+/)[0];
  const roleLabel = (role) => (D.roles[role] ? D.roles[role].label : "Member");
  const openLabel = (m) => (m.open ? D.openTypes[m.openType] || "Open to build" : "");
  const joined = (ts) => (ts ? new Date(ts).toLocaleDateString(Mori.i18n.locale, { month: "short", year: "numeric" }) : "");
  const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return "Link"; } };

  /** The shareable address of a member's profile. */
  const profileUrl = (id) => new URL("network#member/" + encodeURIComponent(id), location.href).href;
  const wide = () => window.matchMedia("(min-width: 761px)").matches;
  async function copyProfile(id) {
    const url = profileUrl(id);
    try {
      await navigator.clipboard.writeText(url);
      toast("Profile link copied", { icon: "link" });
    } catch (e) {
      window.prompt("Copy this link to the profile:", url); // clipboard blocked: let them copy it by hand
    }
  }
  const shareBtn = (id) => `<button class="btn btn--sm btn--ghost pf-share" type="button" data-copy-profile="${esc(id)}">${icon("link")} Copy profile link</button>`;
  /** Report and Block at the foot of a profile (members with a network: Google sign-in and the guest demo). */
  const safetyBtns = (id) => (S.safety.available() ? `
    <span class="pf-safety">
      <button class="btn btn--sm btn--ghost" type="button" data-report="${esc(id)}">${icon("flag")} Report</button>
      <button class="btn btn--sm btn--ghost" type="button" data-block="${esc(id)}">${icon("ban")} Block</button>
    </span>` : "");

  /** LinkedIn and extra links as buttons. */
  function linkButtons(p) {
    const out = [];
    const li = Mori.ui.safeUrl(p.linkedin);
    if (li) out.push(`<a class="btn btn--sm" href="${esc(li)}" target="_blank" rel="noopener noreferrer">${icon("link")} LinkedIn</a>`);
    (p.links || []).forEach((l) => {
      const t = LINK_TYPES[l.type] || LINK_TYPES.other;
      const url = Mori.ui.safeUrl(l && l.url);
      if (!url) return; // only https:// links are shown
      out.push(`<a class="btn btn--sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(url)}">${icon(t.icon)} ${esc(t.id === "other" ? host(url) : t.label)}</a>`);
    });
    return out.join("");
  }

  /** Region and age, for the small print under the headline (only what the member shows). */
  const whereLine = (p) => [p.region, p.age ? `${p.age} years old` : ""].filter(Boolean);
  /** Bubbles under the actions: verified sprints (sprint_reviews), employment (if shown), and when they joined. */
  function factPills(p) {
    const n = p.reviews || 0;
    const sprints = n > 0 ? `${n} verified sprint${n === 1 ? "" : "s"}` : "No verified sprints yet";
    return `<div class="fact-pills">
      <span class="fact-pill">${icon("award")}${esc(sprints)}</span>
      ${p.employment ? `<span class="fact-pill">${icon("briefcase")}${esc(p.employment)}</span>` : ""}
      ${p.joinedAt ? `<span class="fact-pill">${icon("clock")}Joined ${esc(joined(p.joinedAt))}</span>` : ""}
    </div>`;
  }

  /* ---------- Feedback helpers (also used by network.js) ---------- */
  function signInAgain(message) {
    loader.show("Please sign in again", message || "Your sign-in has expired.");
    Mori.auth.clearSession();
    const here = location.pathname.split("/").pop() || "home";
    setTimeout(() => location.replace(Mori.href("./?next=" + encodeURIComponent(here + location.hash))), 1500);
  }
  function fail(err) {
    if (err && err.code === "signed-out") { signInAgain(err.message); return; }
    if (err && err.code === "project-gone" && document.querySelector(".pl-missing")) return; // the page already says so
    Mori.ui.problem((err && err.message) || "Something went wrong. Please try again.");
  }
  /** Disable the button while the change is saved; views re-render when it lands. */
  function busy(btn, work, done) {
    if (!btn || btn.getAttribute("aria-busy") === "true") return;
    btn.setAttribute("aria-busy", "true");
    btn.disabled = true;
    Promise.resolve().then(work).then(
      (res) => { if (document.contains(btn)) { btn.disabled = false; btn.removeAttribute("aria-busy"); } if (done) done(res); },
      (err) => { if (document.contains(btn)) { btn.disabled = false; btn.removeAttribute("aria-busy"); } fail(err); }
    );
  }
  /** First tap arms the button, a second tap within 3 s confirms. */
  function confirmTap(btn, label) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = "1";
    const html = btn.innerHTML;
    btn.textContent = label;
    setTimeout(() => { if (document.contains(btn)) { delete btn.dataset.armed; btn.innerHTML = html; } }, 3000);
    return false;
  }

  /** Open the conversation with a connection (on the Network page, or by going there). */
  function message(id) {
    if (Mori.modal.isOpen()) Mori.modal.close({ restoreFocus: false });
    if (document.body.dataset.page === "network") location.hash = "messages/" + encodeURIComponent(id);
    else location.href = Mori.href("network#messages/" + encodeURIComponent(id));
  }

  /* ---------- Member profile ---------- */
  let shownMember = null; // { id, key } of the profile in the window

  /** An invisible member's profile: name and when they joined, with the default photo. */
  function invisibleHTML(m) {
    const st = N.status(m.id);
    const link = N.link(m.id);
    const id = esc(m.id);
    return `
      ${Mori.ui.coverHTML("")}
      <button class="icon-btn modal-x" data-close aria-label="Close profile">${icon("x")}</button>
      <div class="pf-head">${avatar({ id: m.id, name: m.name }, 88)}</div>
      <div class="pf-body">
        <h2 class="pf-name" id="mpTitle">${esc(m.name)}${m.sample ? Mori.ui.sampleTag() : ""}</h2>
        <div class="fact-pills">${m.joinedAt ? `<span class="fact-pill">${icon("clock")}Joined SandBox ${esc(joined(m.joinedAt))}</span>` : ""}</div>
        ${st === "pending" ? `<div class="mp-action"><div class="mp-status"><span class="chip chip--blue">Request sent ${esc(ago(link.at).toLowerCase())}</span><button class="btn btn--sm" type="button" data-withdraw="${id}">Withdraw</button></div></div>` : ""}
        <section class="pf-sec"><p class="meta pf-invisible-note">${icon("shield")} ${esc(first(m.name))} is invisible on the MORI Network, so you can’t connect or see more of their profile.</p></section>
        <div class="pf-share-row">${safetyBtns(m.id)}</div>
      </div>`;
  }

  function memberHTML(m) {
    if (m.invisible) return invisibleHTML(m);
    const st = N.status(m.id);
    const link = N.link(m.id);
    const id = esc(m.id);
    const list = (items, cls) => items.map((x, i) => `<span class="badge badge--${cls ? cls(i) : "gray"}">${esc(x)}</span>`).join("");
    const open = openLabel(m);

    let action;
    if (st === "connected") {
      action = `
        <div class="mp-status">
          <span class="chip chip--emerald">${icon("check")} Connected</span>
          <button class="btn btn--sm btn--ghost mp-remove" type="button" data-remove="${id}">Remove connection</button>
        </div>
        <button class="btn btn--ink mp-message" type="button" data-message="${id}">${icon("message")} Message</button>`;
    } else if (st === "pending") {
      action = `<div class="mp-status"><span class="chip chip--blue">Request sent ${esc(ago(link.at).toLowerCase())}</span><button class="btn btn--sm" type="button" data-withdraw="${id}">Withdraw</button></div>`;
    } else if (st === "incoming") {
      action = `${link.note ? `<p class="req-note">“${esc(link.note)}”</p>` : ""}<div class="mp-status"><span class="meta">${esc(first(m.name))} wants to connect</span><button class="btn btn--sm" type="button" data-ignore="${id}">Ignore</button><button class="btn btn--sm btn--ink" type="button" data-accept="${id}">${icon("check")} Accept</button></div>`;
    } else {
      action = `
        <form class="mp-connect" data-connect-form="${id}" novalidate>
          <label class="field"><span>Add a note <em class="hint">optional</em></span>
            <textarea class="textarea" name="note" maxlength="300" rows="3" placeholder="Hi ${esc(first(m.name))}, I’m working on… and would love your take."></textarea>
          </label>
          <button class="btn btn--ink" type="submit">${icon("userPlus")} Send request</button>
        </form>`;
    }

    const docs = linkButtons(m) + (m.cvPath ? `<button class="btn btn--sm" type="button" data-member-cv="${id}">${icon("file")} ${esc(m.cvName || "CV")}</button>` : "");
    const docsNote = st === "connected"
      ? (docs ? "" : `<span class="meta">${esc(first(m.name))} hasn’t added a CV or links yet.</span>`)
      : `<span class="meta">CVs are shared with connections.</span>`;

    const n = m.reviews || 0;
    const record = `<section class="pf-sec"><h3>Work record</h3><p class="pf-record-line">${icon("award")} <span>${n ? `<b>${n} verified sprint${n === 1 ? "" : "s"}</b>, confirmed by teammates.` : "No verified sprints yet. The first sprints haven’t run."} <a href="sprints">See the sprints</a></span></p></section>`;
    const lookingFor = open || m.bio
      ? `<section class="pf-sec pf-open"><h3>${m.role === "founder" ? "Building and looking for" : "Looking for"}</h3>${open ? `<p class="pf-open-line"><span class="chip chip--emerald"><i class="live-dot"></i>${esc(open)}</span></p>` : ""}${m.bio && !m.limited ? `<p>${esc(m.bio)}</p>` : ""}</section>`
      : "";
    const more = [
      m.languages.length ? `<section class="pf-sec"><h3>Languages</h3><div class="tags">${list(m.languages.map((l) => `${l.name} · ${l.level}`))}</div></section>` : "",
      `<section class="pf-sec"><h3>CV &amp; links</h3><div class="tags">${docs}${docsNote}</div></section>`,
      `<section class="pf-sec">${factPills(m)}</section>`,
    ].join("");
    const details = m.limited
      ? `${lookingFor}${record}<section class="pf-sec"><p class="meta">${esc(first(m.name))} shares their full profile with connections only. Connect to see their skills, industries, languages and links.</p></section>`
      : `
        ${lookingFor}
        ${record}
        ${m.skills.length || m.industries.length ? `<section class="pf-sec"><h3>Skills and industries</h3><div class="tags">${list(m.skills)}${list(m.industries, (i) => HUES[i % HUES.length])}</div></section>` : ""}
        <details class="pf-more" ${wide() ? "open" : ""}><summary>${icon("chevronDown")} More: links, CV, languages</summary>${more}</details>`;

    return `
      ${Mori.ui.coverHTML(m.cover)}
      <button class="icon-btn modal-x" data-close aria-label="Close profile">${icon("x")}</button>
      <div class="pf-head">${avatar(m, 88, { ring: m.open })}</div>
      <div class="pf-body">
        <h2 class="pf-name" id="mpTitle">${esc(m.name)}${m.sample ? Mori.ui.sampleTag() : ""}</h2>
        <div class="chips">${roleChip(m.role, m.specialty)}</div>
        ${m.headline ? `<p class="pf-headline">${esc(m.headline)}</p>` : ""}
        ${whereLine(m).length ? `<p class="meta pf-meta">${icon("pin")} ${whereLine(m).map(esc).join(" · ")}</p>` : ""}
        <div class="mp-action">${action}</div>
        ${details}
        <div class="pf-share-row">${shareBtn(m.id)}${safetyBtns(m.id)}</div>
      </div>`;
  }
  const memberKey = (m) => N.status(m.id) + JSON.stringify(m);

  function renderMember(m) {
    const root = createModal("memberModal", { label: "Member profile", panelCls: "modal--profile modal--member" });
    const panel = $(".modal", root);
    panel.setAttribute("aria-labelledby", "mpTitle");
    panel.innerHTML = memberHTML(m);
    shownMember = { id: m.id, key: memberKey(m) };
    const form = $("[data-connect-form]", panel);
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const note = form.elements.note.value;
        busy($('button[type="submit"]', form), () => N.connect(m.id, note), () => toast(`Request sent to ${m.name}`, { icon: "userPlus" }));
      });
    }
    return root;
  }
  let shownTitle = ""; // the page's title, put back when the profile closes
  /** Open a member's profile. Resolves false if they can't be found. */
  async function openMember(id, opts = {}) {
    if (id && id === S.session().id && Mori.shell) { Mori.shell.openModal("profile", opts.opener); return true; }
    let m = N.member(id);
    if (!m && N.available()) {
      // Not in the local copy: they may have joined since.
      await N.refresh({ force: true }).catch(() => {});
      m = N.member(id);
    }
    if (!m) {
      if (opts.fromLink) unavailable(opts);
      else Mori.ui.problem("That member couldn’t be found. They may have left SandBox.");
      return false;
    }
    const wasOpen = Mori.modal.isOpen("memberModal");
    const pageTitle = wasOpen ? (shownTitle || document.title) : document.title;
    shownTitle = pageTitle;
    document.title = `SandBox • ${m.name}`; // the profile's own title while it's open
    renderMember(m);
    $("#memberModal .modal").scrollTop = 0;
    if (!wasOpen) {
      Mori.modal.open("memberModal", {
        opener: opts.opener,
        onClose: () => {
          shownMember = null;
          if (shownTitle) { document.title = shownTitle; shownTitle = ""; }
          if (opts.onClose) opts.onClose();
        },
      });
    }
    return true;
  }
  /** A profile address that shows nothing: the member is invisible, has left, or the link is wrong. */
  function unavailable(opts) {
    const root = createModal("memberModal", { label: "Member profile", panelCls: "modal--profile modal--member" });
    const panel = $(".modal", root);
    panel.setAttribute("aria-labelledby", "mpTitle");
    panel.innerHTML = `
      ${Mori.ui.coverHTML("")}
      <button class="icon-btn modal-x" data-close aria-label="Close">${icon("x")}</button>
      <div class="pf-body pf-unavailable">
        <h2 class="pf-name" id="mpTitle">This profile isn’t available</h2>
        <p class="meta">${N.available() ? "The member may be invisible on the MORI Network, may have left, or the link may be incomplete." : "Member profiles need a Google sign-in. Demo accounts stay on this device; the guest demo has sample members."}</p>
        <a class="btn" href="#explore">${icon("compass")} Discover members</a>
      </div>`;
    shownMember = null;
    if (!Mori.modal.isOpen("memberModal")) Mori.modal.open("memberModal", { onClose: opts.onClose });
  }

  /** Keep an open profile in step with new data, without wiping a note being typed. */
  function refreshMember() {
    if (!shownMember || !Mori.modal.isOpen("memberModal")) return;
    const m = N.member(shownMember.id);
    if (!m) { Mori.modal.close(); return; }
    if (memberKey(m) !== shownMember.key) renderMember(m);
  }

  async function openCv(id) {
    const m = N.member(id);
    if (!m || !m.cvPath) return;
    const win = window.open("", "_blank"); // opened now so the browser doesn't block it
    try {
      const url = await Mori.db.cvLink(m.cvPath);
      if (win) win.location = url; else location.href = url;
    } catch (err) {
      if (win) win.close();
      fail(err);
    }
  }

  /* ---------- Connections window ---------- */
  let cnQuery = "";
  function connectionsHTML() {
    const all = N.connections();
    const term = cnQuery.trim().toLowerCase();
    const list = all.filter((p) => !term || [p.name, p.headline, p.region, roleLabel(p.role)].join(" ").toLowerCase().includes(term));
    const row = (p) => `
      <div class="cn-row" role="listitem">
        <button class="cn-who" type="button" data-view="${esc(p.id)}" aria-label="View ${esc(p.name)}’s profile">
          ${avatar(p, 44, { ring: p.open })}
          <span class="cn-copy"><b>${esc(p.name)}</b><span class="meta">${esc(p.headline || [roleLabel(p.role), p.region].filter(Boolean).join(" · "))}</span></span>
        </button>
        ${roleChip(p.role, p.specialty)}
        <div class="cn-actions">
          <button class="btn btn--sm btn--ink" type="button" data-message="${esc(p.id)}">${icon("message")} Message</button>
          <button class="btn btn--sm" type="button" data-view="${esc(p.id)}">Profile</button>
        </div>
      </div>`;
    let body;
    if (!N.available()) body = Mori.ui.empty("network", "Sign in with Google to connect", "Demo accounts stay on this device, so there’s no one to connect with.");
    else if (!all.length) body = `${Mori.ui.empty("userPlus", "No connections yet", "When someone accepts your request, or you accept theirs, they’ll appear here.")}<p class="cn-cta"><a class="btn" href="network#explore">${icon("compass")} Discover members</a></p>`;
    else if (!list.length) body = `<p class="meta cn-none">No connections match “${esc(cnQuery.trim())}”.</p>`;
    else body = `<div class="cn-list" role="list">${list.map(row).join("")}</div>`;
    return `
      <div class="modal-head">
        <div><h2 id="cnTitle">Connections</h2><p class="meta">${all.length ? `${all.length} connection${all.length === 1 ? "" : "s"}` : "Your network on Sandbox"}</p></div>
        <button class="icon-btn modal-x" data-close aria-label="Close connections">${icon("x")}</button>
      </div>
      <div class="modal-body">
        ${all.length > 3 ? `<label class="search cn-search" aria-label="Search your connections">${icon("search")}<input type="search" id="cnQ" placeholder="Search your connections" autocomplete="off" value="${esc(cnQuery)}"></label>` : ""}
        <div id="cnBody">${body}</div>
      </div>`;
  }
  let shownConnections = null; // markup in the window, so refreshes that change nothing leave it alone
  function renderConnections(force) {
    const root = createModal("connectionsModal", { label: "Connections", panelCls: "modal--connections" });
    const panel = $(".modal", root);
    panel.setAttribute("aria-labelledby", "cnTitle");
    const html = connectionsHTML();
    if (!force && html === shownConnections) return root;
    shownConnections = html;
    const hadFocus = document.activeElement && document.activeElement.id === "cnQ";
    panel.innerHTML = html;
    const q = $("#cnQ", panel);
    if (q) {
      q.addEventListener("input", () => {
        cnQuery = q.value;
        shownConnections = connectionsHTML();
        const tmp = document.createElement("div");
        tmp.innerHTML = shownConnections;
        $("#cnBody", panel).innerHTML = $("#cnBody", tmp).innerHTML;
      });
      if (hadFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    }
    Mori.motion.enter($(".cn-list", panel) || panel, ".cn-row");
    return root;
  }
  function openConnections(opener) {
    cnQuery = "";
    if (Mori.shell) Mori.shell.closeMenus();
    renderConnections(true);
    Mori.modal.open("connectionsModal", { opener });
    N.refresh().catch(() => {});
  }

  /* ---------- Requests: people asking to connect with you ---------- */
  function requestsHTML() {
    const incoming = N.available() ? N.incoming() : [];
    let body;
    if (!N.available()) body = `<p class="meta cn-none">Connection requests need a Google sign-in, so demo accounts don’t have any.</p>`;
    else if (!incoming.length) body = `<p class="meta cn-none">No requests waiting. When founders or specialists want to connect, they’ll show up here.</p>`;
    else body = `<div class="cn-list rq-list" role="list">${incoming.map((x) => {
      const p = x.person;
      const id = esc(p.id);
      return `
        <div class="cn-row rq-row" role="listitem">
          <button class="cn-who" type="button" data-view="${id}" aria-label="View ${esc(p.name)}’s profile">${avatar(p, 40, { ring: p.open })}<span class="cn-copy"><b>${esc(p.name)}</b><span class="meta">${esc(p.headline || [p.region, p.specialty || p.role].filter(Boolean).join(" · "))}</span><span class="meta">${esc(Mori.ui.ago(x.at))}</span></span></button>
          ${x.note ? `<p class="rq-note">“${esc(x.note)}”</p>` : ""}
          <div class="rq-actions">
            <button class="btn btn--sm" type="button" data-ignore="${id}">Ignore</button>
            <button class="btn btn--sm btn--ink" type="button" data-accept="${id}">${icon("check")} Accept</button>
          </div>
        </div>`;
    }).join("")}</div>`;
    return `
      <div class="modal-head">
        <div><h2 id="rqTitle">Requests</h2><p class="meta">${incoming.length ? `${incoming.length} waiting` : "People asking to connect with you"}</p></div>
        <button class="icon-btn modal-x" data-close aria-label="Close requests">${icon("x")}</button>
      </div>
      <div class="modal-body"><div id="rqBody">${body}</div></div>`;
  }
  let shownRequests = null;
  function renderRequests(force) {
    const root = createModal("requestsModal", { label: "Requests", panelCls: "modal--connections modal--requests" });
    const panel = $(".modal", root);
    panel.setAttribute("aria-labelledby", "rqTitle");
    const html = requestsHTML();
    if (!force && html === shownRequests) return root;
    shownRequests = html;
    panel.innerHTML = html;
    Mori.motion.enter($(".rq-list", panel) || panel, ".rq-row");
    return root;
  }
  function openRequests(opener, opts = {}) {
    if (Mori.shell) Mori.shell.closeMenus();
    renderRequests(true);
    Mori.modal.open("requestsModal", { opener, onClose: opts.onClose });
    N.refresh().catch(() => {});
  }

  /* ---------- Report and block ---------- */
  function blockMember(id, btn) {
    const p = N.member(id);
    const name = p ? p.name : "this member";
    busy(btn, () => S.safety.block(id), () => {
      if (Mori.modal.isOpen("memberModal")) Mori.modal.close();
      toast(`You blocked ${name}. You won’t see or hear from each other on SandBox.`, { icon: "ban" });
    });
  }

  function openReport(id) {
    const m = N.member(id);
    if (!m) return;
    const guest = S.session().provider === "guest";
    const root = createModal("reportModal", { label: "Report a member", panelCls: "modal--new modal--report" });
    const panel = $(".modal", root);
    panel.setAttribute("aria-labelledby", "rpTitle");
    panel.innerHTML = `
      <div class="modal-head">
        <div><h2 id="rpTitle">Report ${esc(m.name)}</h2><p class="meta">Your report goes to SandBox, never to ${esc(first(m.name))}.${guest ? " In the demo, nothing is sent." : ""}</p></div>
        <button class="icon-btn modal-x" data-close aria-label="Close">${icon("x")}</button>
      </div>
      <form class="modal-body np-form rp-form" id="rpForm" novalidate>
        <fieldset class="rp-reasons" aria-describedby="rpReasonError">
          <legend>What’s wrong?</legend>
          ${S.safety.REPORT_REASONS.map(([k, label]) => `<label class="rp-reason"><input type="radio" name="reason" value="${k}"><span>${esc(label)}</span></label>`).join("")}
          <p class="field-error" id="rpReasonError" role="alert" hidden></p>
        </fieldset>
        <label class="field"><span>What happened? <em class="hint">optional</em></span><textarea class="textarea" name="details" maxlength="2000" rows="4" placeholder="What they did, and where: a message, a connection request, their profile."></textarea></label>
        <label class="rp-also"><input type="checkbox" name="block" checked><span>Also block ${esc(first(m.name))}, so you stop seeing and hearing from each other</span></label>
      </form>
      <div class="modal-foot">
        <button class="btn" type="button" data-close>Cancel</button>
        <button class="btn btn--ink" type="submit" form="rpForm">${icon("flag")} Send report</button>
      </div>`;
    const form = $("#rpForm", panel);
    const reasonError = $("#rpReasonError", panel);
    form.addEventListener("change", (e) => { if (e.target.name === "reason") reasonError.hidden = true; });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const picked = $('input[name="reason"]:checked', form);
      if (!picked) {
        reasonError.textContent = "Choose what’s wrong.";
        reasonError.hidden = false;
        $('input[name="reason"]', form).focus();
        return;
      }
      const reason = picked.value;
      const details = form.elements.details.value;
      const alsoBlock = form.elements.block.checked;
      busy($('button[type="submit"]', panel), async () => {
        await S.safety.report(id, reason, details);
        if (alsoBlock) await S.safety.block(id);
      }, () => reported(panel, m, reason, details, alsoBlock, guest));
    });
    Mori.modal.open("reportModal"); // focus goes back to whatever opened the profile
  }

  /** The report is saved: say what happens next, and email it to SandBox so it's seen straight away. */
  function reported(panel, m, reason, details, blocked, guest) {
    const mail = (window.MORI_CONFIG || {}).contactEmail;
    const label = (S.safety.REPORT_REASONS.find(([k]) => k === reason) || [reason, reason])[1];
    const body = [
      "Member report",
      "",
      `Member: ${m.name}`,
      `Profile: ${profileUrl(m.id)}`,
      `Reason: ${label}`,
      `What happened: ${String(details || "").trim() || "(not given)"}`,
      "",
      `Reported by: ${S.me().name} (${profileUrl(S.me().id)})`,
    ].join("\n");
    const href = !guest && mail ? `mailto:${mail}?subject=${encodeURIComponent("SandBox report: " + m.name)}&body=${encodeURIComponent(body.slice(0, 1800))}` : "";
    panel.innerHTML = `
      <div class="modal-head">
        <div><h2 id="rpTitle" tabindex="-1">Thanks for telling us</h2></div>
        <button class="icon-btn modal-x" data-close aria-label="Close">${icon("x")}</button>
      </div>
      <div class="modal-body rp-done">
        <p>${guest ? "This is the demo, so the report stays in this browser and nothing is sent." : `Your report about ${esc(m.name)} is saved for SandBox to review. ${esc(first(m.name))} won’t know you reported them.`}</p>
        ${blocked ? `<p class="meta">You also blocked ${esc(first(m.name))}. You can unblock them in Settings → Privacy.</p>` : ""}
        ${href ? `<p class="meta">Your email app should open with the report addressed to SandBox, so we see it straight away. If it didn’t, use the button.</p>` : ""}
      </div>
      <div class="modal-foot">
        ${href ? `<a class="btn" href="${esc(href)}">${icon("mail")} Email the report</a>` : ""}
        <button class="btn btn--ink" type="button" data-close>Done</button>
      </div>`;
    $("#rpTitle", panel).focus();
    if (href) location.href = href; // opens the email draft; the page stays put
  }

  /* ---------- Actions (delegated) ---------- */
  document.addEventListener("click", (e) => {
    // A Discover card: anywhere but its buttons and links opens the profile
    const card = e.target.closest("[data-person]");
    if (card && !e.target.closest("button, a, input, select, textarea, label, .pcard-actions")) {
      openMember(card.dataset.person, { opener: card.querySelector("[data-view]") });
      return;
    }
    const t = e.target.closest("[data-view],[data-connect],[data-withdraw],[data-accept],[data-ignore],[data-remove],[data-member-cv],[data-message],[data-connections],[data-requests],[data-copy-profile],[data-report],[data-block]");
    if (!t) return;
    const d = t.dataset;
    if (d.report) { e.preventDefault(); openReport(d.report); return; }
    if (d.block) { e.preventDefault(); if (confirmTap(t, "Tap again to block")) blockMember(d.block, t); return; }
    if ("connections" in d) { e.preventDefault(); openConnections(t); return; }
    if ("requests" in d) { e.preventDefault(); openRequests(t); return; }
    if (d.view) { e.preventDefault(); openMember(d.view, { opener: t }); return; }
    if (d.copyProfile) { e.preventDefault(); copyProfile(d.copyProfile); return; }
    if (d.message) { e.preventDefault(); message(d.message); return; }
    if (d.memberCv) { openCv(d.memberCv); return; }
    if (t.closest(".req")) return; // the Requests tab animates its own rows

    const id = d.connect || d.withdraw || d.accept || d.ignore || d.remove;
    const p = N.member(id);
    const name = p ? p.name : "this member";
    if (d.connect) busy(t, () => N.connect(id), () => toast(N.status(id) === "connected" ? `You’re now connected with ${name}` : `Request sent to ${name}`, { icon: "userPlus" }));
    else if (d.accept) busy(t, () => N.accept(id), () => toast(`You’re now connected with ${name}`, { icon: "check" }));
    else if (d.ignore) busy(t, () => N.ignore(id), () => toast("Request ignored", { icon: "x" }));
    else if (d.withdraw) busy(t, () => N.withdraw(id), () => toast("Request withdrawn", { icon: "x" }));
    else if (d.remove && confirmTap(t, "Tap again to remove")) busy(t, () => N.remove(id), () => toast(`${name} is no longer a connection`, { icon: "x" }));
  });

  // New data from Supabase, or a change you just made.
  document.addEventListener("mori:change", (e) => {
    const key = e.detail && e.detail.key;
    if (key !== "network" && key !== "links") return;
    refreshMember();
    if (Mori.modal.isOpen("connectionsModal")) renderConnections();
    if (Mori.modal.isOpen("requestsModal")) renderRequests();
  });

  Mori.people = { HUES, roleLabel, openLabel, openMember, openConnections, openRequests, message, linkButtons, factPills, whereLine, busy, fail, confirmTap, signInAgain, profileUrl, copyProfile, shareBtn };
})();
