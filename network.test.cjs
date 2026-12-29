const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function lobby() {
  let now = 0;
  const source = ["arena.js", "progress.js", "network.js"]
    .map((file) => fs.readFileSync(path.join(__dirname, file), "utf8"))
    .join("\n");
  const env = {
    match: null,
    stats: { name: "Test" },
    state: "room",
    gameSound() {},
    showMatch() {
      env.state = "play";
    },
    matchMedia: () => ({ matches: false }),
    performance: { now: () => now },
    document: { querySelector: () => null },
  };
  const api = vm.runInNewContext(
    source +
      `
    link={token:"local",created:50,joined:0,known:new Map(),peers:new Map(),cooldown:new Map(),
      room:{getPeers:()=>({})},channel:{send:async()=>{}},host:false};
    ({link,hostOrder,tick:()=>maintainRoom(link),message:data=>receiveNetwork(link,"other",data)})
  `,
    env,
  );
  return {
    ...api,
    env,
    step(ms) {
      now += ms;
      api.tick();
    },
  };
}
test("A populated room takes precedence, then the oldest room", () => {
  const { hostOrder } = lobby();
  const first = { token: "z", created: 50, seats: 0 },
    second = { token: "a", created: 100, seats: 0 };
  assert.ok(hostOrder(first, second) < 0);
  assert.ok(hostOrder(second, first) > 0);
  second.seats = 1;
  assert.ok(hostOrder(second, first) < 0);
});
test("A welcome without snapshots times out, returns to bots and retries", () => {
  const { step, message, link, env } = lobby();
  const presence = { token: "other", created: 1, host: true, seats: 0, free: true };
  message({ presence });
  step(350);
  message({ welcome: 1 });
  assert.equal(link.peer, "other");
  step(4700);
  assert.equal(env.state, "play");
  assert.ok(link.host);
  message({ presence });
  step(100);
  assert.ok(link.host);
  step(8050);
  message({ presence });
  step(350);
  assert.equal(link.peer, "other");
  assert.ok(!link.host);
});
test("Waiting for the network library does not block gameplay", () => {
  const { link, step, env } = lobby();
  link.room = null;
  step(1800);
  assert.ok(link.host && env.match.network);
  assert.equal(env.state, "play");
});
