// The MORI Network as real signed-in members on staging: messages arrive live, only connections
// can message each other, a request accepted connects two members, and a block hides both ways.
// Each browser project uses its own pairs of test members, so the three run side by side safely
// (owner ↔ collab1–10 are connected by the seed; collab2–10 aren't connected to each other).
import { test, expect, runId } from "./fixtures.mjs";

const PAIRS = {
  connect: { "e2e-chromium-desktop": ["collab2", "collab3"], "e2e-webkit-desktop": ["collab4", "collab5"], "e2e-chromium-mobile": ["collab6", "collab7"] },
  block: { "e2e-chromium-desktop": ["collab8", "collab9"], "e2e-webkit-desktop": ["collab9", "collab10"], "e2e-chromium-mobile": ["collab8", "collab10"] },
};
const pair = (kind, testInfo) => PAIRS[kind][testInfo.project.name] || PAIRS[kind]["e2e-chromium-desktop"];
const unlink = async (sb, a, b) => {
  await sb.from("connections").delete().or(`and(requester_id.eq.${a},addressee_id.eq.${b}),and(requester_id.eq.${b},addressee_id.eq.${a})`);
};

test("[E2E-07] a message from a connection arrives live, without a reload", async ({ asUser, api }, testInfo) => {
  const { sb: owner, id: ownerId } = await api("owner");
  const page = await asUser("collab1");
  await page.goto("/network#messages");
  await page.waitForFunction(() => window.Mori && Mori.state && Mori.state.live);
  await page.waitForTimeout(1500); // let the live channel subscribe
  const text = `E2E live ${runId} ${testInfo.project.name}`;
  const { error } = await owner.from("messages").insert({ recipient_id: (await api("collab1")).id, body: text });
  expect(error).toBeNull();
  await page.waitForFunction(([from, body]) => Mori.state.chat.thread(from).some((m) => m.body === body), [ownerId, text], { timeout: 15000 });
});

test("[E2E-07] nobody can message a member they aren't connected to", async ({ api }) => {
  const { sb } = await api("collab11"); // connected to nobody
  const { id: ownerId } = await api("owner");
  const { error } = await sb.from("messages").insert({ recipient_id: ownerId, body: "should be refused" });
  expect(error).not.toBeNull();
});

test("[E2E-07] a request, accepted in the app, lets the two members message each other", async ({ asUser, api }, testInfo) => {
  const [a, b] = pair("connect", testInfo);
  const A = await api(a);
  const B = await api(b);
  await unlink(A.sb, A.id, B.id); // a crashed earlier run may have left one
  try {
    const { error: sendErr } = await A.sb.from("messages").insert({ recipient_id: B.id, body: "before connecting" });
    expect(sendErr).not.toBeNull(); // not connected yet: refused
    const { error } = await A.sb.from("connections").insert({ addressee_id: B.id, note: "E2E hello" });
    expect(error).toBeNull();
    const page = await asUser(b);
    await page.goto("/network");
    await page.waitForFunction((id) => window.Mori && Mori.state.network && Mori.state.network.status(id) === "incoming", A.id, { timeout: 15000 });
    await page.evaluate((id) => Mori.state.network.accept(id), A.id);
    const { data: row } = await A.sb.from("connections").select("status").eq("requester_id", A.id).eq("addressee_id", B.id).single();
    expect(row.status).toBe("accepted");
    const { error: after } = await A.sb.from("messages").insert({ recipient_id: B.id, body: `E2E connected ${runId}` });
    expect(after).toBeNull();
  } finally {
    await unlink(A.sb, A.id, B.id);
  }
});

test("[E2E-07] a block hides the two members from each other, and a request between them is refused", async ({ api }, testInfo) => {
  const [a, b] = pair("block", testInfo);
  const A = await api(a);
  const B = await api(b);
  await A.sb.from("member_blocks").delete().eq("blocker_id", A.id).eq("blocked_id", B.id);
  const sees = async (who, id) => ((await who.sb.rpc("member_directory")).data || []).some((m) => m.id === id);
  expect(await sees(A, B.id)).toBe(true);
  try {
    const { error } = await A.sb.from("member_blocks").insert({ blocked_id: B.id });
    expect(error).toBeNull();
    expect(await sees(A, B.id)).toBe(false);
    expect(await sees(B, A.id)).toBe(false);
    const { error: req } = await B.sb.from("connections").insert({ addressee_id: A.id });
    expect(req).not.toBeNull();
  } finally {
    await A.sb.from("member_blocks").delete().eq("blocker_id", A.id).eq("blocked_id", B.id);
    await unlink(A.sb, A.id, B.id);
  }
  expect(await sees(A, B.id)).toBe(true); // unblocking brings them back
});
