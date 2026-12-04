#!/usr/bin/env node
// Visit the main pages in a language and list English still showing (text and labels).
//
//   node .claude/skills/mori-sandbox/scripts/i18n_cover.mjs <id|zh> <port> [phone] [--shots <dir>]
//
// Needs the site served locally first (PORT=<port> node tests/serve.mjs). Uses the guest demo,
// so no Supabase is involved. Prints "<lang>: N English-looking strings" and each one with the page
// it was found on. Loanwords ("go-to-market", "end-to-end") are expected leftovers.
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const [lang = "id", port = "4180"] = args;
const phone = args.includes("phone");
const shotsAt = args.indexOf("--shots");
const shots = shotsAt >= 0 ? args[shotsAt + 1] : null;
const BASE = `http://127.0.0.1:${port}`;

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
await ctx.addInitScript((l) => { try { if (!localStorage.getItem("mori.lang")) localStorage.setItem("mori.lang", JSON.stringify(l)); } catch { /* storage blocked */ } }, lang);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

const EN = /\b(the|and|your|you|to|of|is|with|for|this|from|on|in|at|or|a|an|it|be|are|can|will|what|who|how)\b/i;
const left = new Map();
async function check(where) {
  const list = await page.evaluate(() => {
    const out = [];
    const ok = (el) => el && !el.closest("script,style,[translate='no'],textarea,[contenteditable='true']");
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!ok(el) || !el.getClientRects().length) continue;
      out.push(n.nodeValue.replace(/\s+/g, " ").trim());
    }
    document.querySelectorAll("[placeholder],[aria-label],[title]").forEach((el) => {
      if (!ok(el)) return;
      ["placeholder", "aria-label", "title"].forEach((a) => { const v = el.getAttribute(a); if (v) out.push("@" + v.replace(/\s+/g, " ").trim()); });
    });
    return out;
  });
  for (const t of list) {
    const s = t.replace(/^@/, "");
    if (/[A-Za-z]{3}/.test(s) && EN.test(s) && s.split(" ").length >= 2 && !left.has(t)) left.set(t, where);
  }
}
async function go(url, where, wait = 1200) {
  await page.goto(BASE + url);
  await page.waitForTimeout(wait);
  await check(where);
  if (shots) await page.screenshot({ path: `${shots}/${lang}${phone ? "-phone" : ""}-${where.replace(/\W+/g, "-")}.png` });
}

for (const [u, w] of [["/", "landing"], ["/about", "about"], ["/partners", "partners"], ["/legal", "legal"], ["/toolkits", "toolkits"], ["/contact", "contact"]]) await go(u, w);
await page.goto(BASE + "/");
await page.waitForTimeout(600);
await Promise.all([page.waitForURL(/\/home/), page.click("#heroAuth [data-guest]")]);
await page.waitForTimeout(4500);
await check("home");
for (const [u, w] of [["/network", "network"], ["/network#messages", "messages"], ["/projects", "projects"], ["/sprints", "sprints"], ["/directory", "directory"], ["/subscription", "subscription"]]) await go(u, w);
const href = await page.evaluate(() => { const a = document.querySelector("a[href*='project?id=']"); return a && a.getAttribute("href"); });
if (href) {
  const base = "/" + href.replace(/^\//, "").replace(/#.*$/, "");
  for (const t of ["mainframe", "tasks", "docs", "launch", "people", "finance", "marketing", "metrics", "funding", "programs", "compliance", "gtm", "interviews", "canvas", "ladder", "toolkits"]) await go(`${base}#${t}`, "planner " + t, 900);
}
await go("/home", "home again", 1500);
for (const tab of ["account", "preferences", "privacy", "projects", "notifications"]) {
  await page.evaluate((t) => { const a = document.querySelector(`[data-modal='settings'][data-tab='${t}']`) || document.querySelector("[data-modal='settings']"); if (a) { a.dataset.tab = t; a.click(); } }, tab);
  await page.waitForTimeout(500);
  await check("settings " + tab);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
}
await page.evaluate(() => { const a = document.querySelector("[data-modal='profile']"); if (a) a.click(); });
await page.waitForTimeout(700);
await check("profile");
await page.keyboard.press("Escape");
await go("/onboarding?edit=1", "onboarding");

console.log(`${lang}${phone ? " phone" : ""}: ${left.size} English-looking strings`);
for (const [t, w] of left) console.log(`  [${w}] ${t.slice(0, 150)}`);
if (errors.length) console.log("page errors:", errors.slice(0, 6));
await browser.close();
