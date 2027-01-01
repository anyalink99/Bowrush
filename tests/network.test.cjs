const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function lobby() {
  let now = 0;
  const source = ["arena.js", "progress.js", "network.js"]
    .map((file) => fs.readFileSync(path.join(__dirname, "../src", file), "utf8"))
    .join("\n");
  const env = {
    match: null,
    stats: { name: "Test" },
    state: "room",
    volumes: {},
    gameSound() {},
    refreshLobby() {},
    showLobby() {
      env.state = "room";
    },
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
    ({link,hostOrder,Match,becomeHost,checkpoint,stepsFor,startPrivateMatch,bestRoomHost,forgetPeer,STEP,predictStep,reconcile,enqueueInputs,remoteInputs,
      snapshot,readFrame,resetStream,interpolate,tick:()=>maintainRoom(link),message:(data,id="other")=>receiveNetwork(link,id,data)})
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

function stream() {
  const api = lobby();
  const { link, env, Match } = api;
  const host = new Match("Host", () => {});
  host.network = true;
  const guest = host.replaceSlot(1, true, "Guest");
  const peer = { slot: 1, sounds: [], ack: 0, queued: 0, inputs: [] };
  const client = (env.match = new Match("Guest", () => {}));
  const sent = [];
  link.channel.send = async (data) => sent.push(data);
  Object.assign(link, { slot: 1, peer: "other", version: -1, joinId: 1 });
  api.resetStream(link);
  const packet = () => JSON.parse(JSON.stringify(api.snapshot(host, peer)));
  return { ...api, host, guest, peer, client, sent, packet };
}

test("Simulation advances exactly 90 steps per second regardless of render rate", () => {
  const { stepsFor } = lobby();
  for (const fps of [30, 60, 90, 120, 144, 240]) {
    const clock = {};
    let steps = 0;
    for (let i = 0; i < fps; i++) steps += stepsFor(clock, 1 / fps);
    assert.equal(steps, 90);
  }
});
test("A missing delta requests a full frame, preserves the roster and rejects stale packets", () => {
  const { host, guest, client, packet, readFrame, sent, peer } = stream();
  guest.level = 7;
  guest.pending = 1;
  guest.skills["Орбита"] = 1;
  host.offer(guest);
  const full = packet();
  assert.ok(readFrame(full));
  assert.equal(client.hero.name, "Guest");
  assert.equal(client.choices[0][0], "Изгнать навык");
  const oldChoices = client.choices;
  host.time += 0.05;
  const missing = packet();
  assert.ok(JSON.stringify(missing).length < JSON.stringify(full).length / 2);
  host.replaceSlot(3, true, "Player3");
  host.time += 0.05;
  assert.equal(readFrame(packet()), false);
  assert.equal(sent.at(-1).resync, true);
  assert.equal(client.list.filter((a) => !a.id).length, 2);
  peer.full = true;
  assert.ok(readFrame(packet()));
  assert.equal(client.list.filter((a) => !a.id).length, 3);
  assert.equal(client.choices, oldChoices);
  assert.equal(readFrame(missing), false);
  host.replaceSlot(3, false);
  host.choose(0, guest, full.skills[0]);
  assert.ok(readFrame(packet()));
  assert.equal(client.list.filter((a) => !a.id).length, 2);
  assert.equal(client.choices.length, 0);
  assert.equal(client.hero.skills["Орбита"], undefined);
});
test("Prediction replays only unacknowledged movement and a dash never applies combat twice", () => {
  const {
    host,
    client,
    guest,
    peer,
    link,
    readFrame,
    packet,
    STEP,
    predictStep,
    enqueueInputs,
    remoteInputs,
  } = stream();
  Object.assign(guest, { x: 1030, y: 800, nova: 1, ram: 1, dashWait: 0 });
  for (const a of host.list) if (a !== guest) Object.assign(a, { x: 300, y: 300 });
  readFrame(packet());
  const inputs = Array.from({ length: 18 }, (_, i) => [i + 1, 1, 0, 0, i === 0 ? 2 : 0]);
  for (const row of inputs) predictStep(client, link.predicted, row);
  assert.equal(client.shots.length, 0);
  assert.ok(Math.abs(link.predicted.x - (1030 + 126 + 4 * STEP * 220)) < 1e-6);
  link.history = inputs.slice();
  enqueueInputs(peer, { inputs });
  enqueueInputs(peer, { inputs });
  assert.equal(peer.inputs.length, 18);
  const session = { peers: new Map([["guest", peer]]) };
  for (let i = 0; i < 9; i++) {
    remoteInputs(host, session);
    host.move(guest, STEP, guest.input);
    host.time += STEP;
  }
  assert.equal(peer.ack, 9);
  assert.equal(host.shots.length, 12);
  const expected = link.predicted.x;
  assert.ok(readFrame(packet()));
  assert.equal(link.history.length, 9);
  assert.ok(Math.abs(link.predicted.x - expected) < 0.2);
});
test("Remote arrows keep identity through removal and interpolation across angle wrap", () => {
  const { host, client, guest, packet, readFrame, link, interpolate } = stream();
  host.hero.aim = Math.PI - 0.1;
  host.launch(guest, guest, 0);
  host.launch(host.hero, host.hero, 0);
  const start = host.shots[1].x;
  assert.ok(readFrame(packet()));
  host.time += 0.1;
  host.hero.aim = -Math.PI + 0.1;
  host.shots.shift();
  host.shots[0].x += 50;
  const next = packet();
  assert.equal(next.shots[0].length, 3);
  assert.ok(readFrame(next));
  link.renderTime = 0.05;
  interpolate(client, link, 0);
  assert.equal(client.shots.length, 1);
  assert.equal(client.shots[0].owner, client.list[0]);
  assert.equal(client.shots[0].x, start + 25);
  assert.ok(Math.abs(client.list[0].aim - Math.PI) < 0.01);
});
test("A hit is sent once, with locally simulated particles and damage numbers", () => {
  const { host, client, packet, readFrame } = stream();
  host.impact(host.hero, host.list[1], 50, 0, true, false);
  const full = packet();
  assert.equal(full.fx.length, 2);
  assert.ok(readFrame(full));
  assert.equal(client.fx.filter((f) => f.spark).length, 13);
  assert.equal(packet().fx.length, 0);
  client.animateEffects(1);
  assert.equal(client.fx.length, 0);
});
test("Dense volleys survive full frames, deltas and interpolation, including ultrawide edges", () => {
  const { host, client, guest, packet, readFrame, link, interpolate, peer } = stream();
  guest.x = 42;
  guest.y = 800;
  peer.view = [2480, 980];
  for (let i = 0; i < 450; i++) host.launch(guest, { x: 50 + i * 4.8, y: 800 }, 0);
  assert.ok(readFrame(packet()));
  host.time += 0.05;
  for (const shot of host.shots) shot.x += 7;
  assert.ok(readFrame(packet()));
  link.renderTime = 0.025;
  interpolate(client, link, 0);
  assert.equal(client.shots.length, 450);
  assert.ok(client.shots.every((s) => s.owner === client.hero));
  assert.equal(client.shots[0].x, 53.5);
  assert.ok(client.shots.at(-1).x > 2100);
});
test("PvP damage displays one outgoing or incoming value per participant", () => {
  const { host, guest, packet, snapshot } = stream();
  guest.immune = 0;
  host.hero.crit = 0;
  host.hit(guest, host.hero, 12, true, 0);
  const incoming = packet().fx.filter((f) => f.text);
  const outgoing = snapshot(host, { slot: 0, sounds: [] }).fx.filter((f) => f.text);
  assert.equal(incoming.length, 1);
  assert.equal(outgoing.length, 1);
  assert.equal(incoming[0].text, "−12");
  assert.equal(outgoing[0].text, "12");
});

test("Guests receive loot motion, cache markers, life rewards and revenge on full and delta frames", () => {
  const { host, guest, client, packet, readFrame } = stream();
  host.drops = [];
  host.scatter(host.hero, 26, true);
  host.drop(guest, "heart");
  Object.assign(guest, { lifeKills: 7, lifeXP: 250, revenge: 0, multi: 3, multiAt: 1 });
  host.list[3].grade = 4;
  host.rushEnd = 20;
  guest.reserve = 190;
  guest.lastRun = { earned: 120, lost: 84 };
  guest.grave = { carrier: 3, until: 20 };
  guest.look = host.list[3].look;
  host.list.at(-1).hoard = 28;
  assert.ok(readFrame(packet()));
  assert.equal(client.hero.revenge, 0);
  assert.equal(client.hero.lifeXP, 250);
  assert.equal(client.rushEnd, 20);
  assert.equal(client.hero.reserve, 190);
  assert.equal(client.hero.grave.carrier, 3);
  assert.equal(client.hero.lastRun.lost, 84);
  assert.equal(client.hero.look, host.list[3].look);
  assert.equal(client.hero.multi, 3);
  assert.equal(client.list[3].grade, 4);
  assert.equal(client.list.at(-1).hoard, 28);
  assert.deepEqual(
    Array.from(client.drops, (d) => d.value),
    [15, 7, 3, 1, 0],
  );
  assert.ok(client.drops[0].site && client.drops[0].flight);
  assert.equal(client.drops.at(-1).type, "heart");
  client.animateLoot(0.03);
  host.time += 1;
  host.animateLoot(1);
  guest.revenge = null;
  assert.ok(readFrame(packet()));
  assert.equal(client.hero.revenge, null);
  assert.equal(client.drops[0].flight, 0);
});

test("Host migration restores a revenge mark only when the original rival returns", () => {
  const { Match, env, link, becomeHost, checkpoint, message } = lobby();
  const arena = new Match("Host", () => {});
  arena.network = true;
  const next = arena.replaceSlot(1, true, "Next"),
    rival = arena.replaceSlot(2, true, "Rival");
  next.revenge = 2;
  rival.revenge = 1;
  link.transfer = {
    world: checkpoint(arena),
    slots: [
      ["old", 0],
      ["local", 1],
      ["remote", 2],
    ],
  };
  becomeHost(link);
  assert.equal(env.match.hero.revenge, null);
  assert.ok(env.match.list[2].id);
  message({ presence: { token: "remote" } });
  message({ join: true, token: "remote", joinId: 1, name: "Rival" });
  assert.equal(env.match.hero.revenge, 2);
  assert.equal(env.match.list[2].revenge, 1);
  message({ release: true, joinId: 1 });
  assert.equal(env.match.hero.revenge, null);
});

function privateRoom(creator = false) {
  const api = lobby(),
    s = api.link;
  Object.assign(s, { code: "ABCDEFGH2345", creator, ready: true });
  s.room.getTopology = () => ({ peerId: "here", directPeerIds: ["other"] });
  return api;
}
test("Private guests wait through missing relays, long timeouts and a failed welcome without creating a match", () => {
  const { link, env, step, message, becomeHost } = privateRoom();
  link.ready = false;
  step(12000);
  link.ready = true;
  step(12000);
  assert.equal(link.host, false);
  assert.equal(env.match, null);
  message({ presence: { token: "owner", host: true, free: true } });
  step(350);
  assert.equal(link.peer, "other");
  message({ welcome: 1 });
  step(5300);
  assert.equal(link.peer, null);
  step(9000);
  becomeHost(link);
  assert.equal(link.host, false);
  assert.equal(env.state, "room");
  assert.equal(env.match, null);
});
test("A private lobby starts only on the creator's explicit action and a guest cannot restart it", () => {
  const owner = privateRoom(true),
    guest = privateRoom();
  owner.step(30000);
  assert.equal(owner.link.host, false);
  guest.startPrivateMatch(guest.link);
  assert.equal(guest.env.match, null);
  owner.startPrivateMatch(owner.link);
  assert.ok(owner.link.host && owner.env.match.network);
  const match = owner.env.match;
  owner.startPrivateMatch(owner.link);
  assert.equal(owner.env.match, match);
  guest.message({ presence: { creator: true, token: "boss", host: true, free: true } });
  guest.step(350);
  guest.message({ full: true });
  guest.step(18000);
  assert.equal(guest.link.host, false);
  assert.equal(guest.env.match, null);
});
test("A-B-C picks the central host once, even if the bridge later disappears", () => {
  const owner = privateRoom(true),
    bridge = privateRoom(),
    guest = privateRoom();
  owner.message({ presence: { token: "bridge", direct: ["here", "remote"] } });
  owner.message({ presence: { token: "third", direct: ["other"] } }, "remote");
  owner.startPrivateMatch(owner.link);
  assert.equal(owner.link.startFor, "bridge");
  assert.equal(owner.env.match, null);
  const command = { presence: { creator: true, token: "owner", host: false, startFor: owner.link.startFor } };
  bridge.link.token = "bridge";
  guest.link.token = "third";
  for (const client of [bridge, guest]) {
    client.message(command);
    client.step(350);
  }
  assert.equal(bridge.link.host, true);
  assert.equal(guest.link.host, false);
  const world = bridge.env.match;
  bridge.message(command);
  bridge.step(700);
  assert.equal(bridge.env.match, world);
  for (const client of [owner, guest]) {
    client.message({ presence: { host: true, token: "bridge", free: true } });
    client.step(350);
    assert.equal(client.link.peer, "other");
    client.forgetPeer(client.link, "other");
    client.step(18000);
    client.startPrivateMatch(client.link);
    assert.ok(!client.link.host && !client.env.match);
  }
});
test("A private guest can resume a match only on explicit handoff from its own host", () => {
  const { link, env, message, Match, checkpoint, step } = privateRoom();
  const arena = new Match("Host", () => {});
  arena.network = true;
  arena.replaceSlot(1, true, "Next");
  arena.time = 75;
  message({ presence: { host: true, token: "boss", free: true } });
  step(350);
  Object.assign(link, { slot: 1, hadRemoteFrame: true, welcomed: true });
  env.match = new Match("Next", () => {});
  env.state = "play";
  const handoff = {
    world: checkpoint(arena),
    slots: [
      ["boss", 0],
      ["local", 1],
    ],
  };
  message({ handoff }, "outsider");
  assert.equal(link.host, false);
  message({ handoff });
  assert.equal(link.host, true);
  assert.equal(env.match.time, 75);
  assert.equal(env.match.hero.slot, 1);
});
test("A private disconnect discards frozen state, then reconnects to the same arena", () => {
  const { link, env, Match, message, step, forgetPeer } = privateRoom();
  const host = { presence: { host: true, token: "boss", free: true } };
  message(host);
  step(350);
  const first = link.joinId;
  env.match = new Match("Guest", () => {});
  env.match.hero.kills = 7;
  env.state = "play";
  Object.assign(link, { hadRemoteFrame: true, welcomed: true });
  forgetPeer(link, "other");
  assert.equal(link.progress.kills, 7);
  assert.equal(env.match, null);
  assert.equal(env.state, "room");
  step(9000);
  assert.equal(link.host, false);
  message(host);
  step(350);
  assert.equal(link.peer, "other");
  assert.ok(link.joinId > first);
  message({ welcome: 1, joinId: first });
  assert.ok(!link.welcomed);
});
