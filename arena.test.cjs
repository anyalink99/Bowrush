const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const simulation = fs.readFileSync(path.join(__dirname, "arena.js"), "utf8");
const { Match, blocks, overlap, upgrades, CAPACITY, nests, lava, bridges, riverX } = vm.runInNewContext(
  simulation + "\n({ Match, blocks, overlap, upgrades, CAPACITY, nests, lava, bridges, riverX })",
);
const idle = { x: 0, y: 0, aim: 0, fire: false, dash: false };
function duel() {
  const m = new Match("Лучник", () => {});
  m.drops = [];
  m.list.length = 2;
  const [a, b] = m.list;
  Object.assign(a, { x: 950, y: 800, immune: 0 });
  Object.assign(b, { x: 1140, y: 800, immune: 0 });
  return m;
}

test("Spawn points and crystals are reachable outside the walls", () => {
  const m = new Match("Лучник", () => {});
  assert.equal(m.list.length, CAPACITY + nests.length);
  for (const a of [...m.list, ...m.drops]) {
    assert.ok(!lava(a.x, a.y));
    assert.ok(!blocks.some((b) => overlap(a.x, a.y, 14, b)));
  }
  m.tick(1 / 90, idle);
  assert.equal(m.hero.xp, 0);
});

test("An arrow hits once, awards a point and keeps combat running past 12 kills", () => {
  const m = duel(),
    [a, b] = m.list;
  a.kills = 11;
  b.hp = 15;
  m.shoot(a);
  for (let i = 0; i < 60; i++) m.arrows(1 / 90);
  assert.equal(a.kills, 12);
  assert.equal(b.hp, 0);
  assert.ok(!m.over);
  assert.equal(m.shots.length, 0);
  const t = m.time;
  m.tick(0.01, idle);
  assert.ok(m.time > t);
});

test("Crates block movement even during a dash, and reflect upgraded shots", () => {
  const m = duel(),
    a = m.hero;
  Object.assign(a, { x: 895, y: 703, bounce: 1, aim: Math.PI });
  m.shoot(a);
  for (let i = 0; i < 12; i++) m.arrows(1 / 90);
  assert.ok(m.shots[0].dx > 0);
  assert.equal(m.shots[0].bounces, 0);
  for (let i = 0; i < 18; i++) m.move(a, 1 / 90, { ...idle, x: -1, dash: i === 0 });
  assert.ok(a.x >= 860);
  assert.ok(a.dashWait > 0);
});

test("Levelling keeps combat running and offers three different upgrades", () => {
  const m = duel(),
    a = m.hero;
  for (let i = 0; i < a.next; i++) m.drop(a, "gem");
  m.tick(0.01, idle);
  assert.equal(new Set(m.choices).size, 3);
  assert.equal(a.level, 2);
  const selected = m.choices[1][0];
  const t = m.time;
  m.tick(0.01, idle);
  assert.ok(m.time > t);
  m.choose(1);
  assert.equal(a.skills[selected], 1);
  assert.equal(m.choices.length, 0);
});

test("Fire, frost and poison can be combined with multishot", () => {
  const m = duel(),
    [a, b] = m.list;
  for (const i of [0, 1, 5, 7]) upgrades[i][5](a);
  m.shoot(a);
  assert.equal(m.shots.length, 2);
  m.hit(b, a, 10, true);
  const hp = b.hp;
  m.tick(0.01, idle);
  assert.ok(b.burn > 0 && b.slow > 0 && b.venom > 0);
  assert.ok(b.hp < hp);
});

test("A lethal hit ends the match immediately unless dodged", () => {
  const m = duel(),
    [a, b] = m.list;
  a.dash = 0.1;
  m.hit(a, b, 500);
  assert.ok(!m.over);
  a.dash = 0;
  m.hit(a, b, 500);
  assert.ok(m.over);
  assert.equal(m.finisher, b.name);
});

test("Grazing the hood connects and pushes the bot away", () => {
  const m = duel(),
    [a, b] = m.list;
  b.y += 40;
  m.shoot(a);
  for (let i = 0; i < 32; i++) m.arrows(1 / 90);
  assert.ok(b.hp < b.max);
  assert.equal(m.combo, 1);
  assert.ok(b.shoveX > 0);
  assert.ok(m.fx.some((f) => f.spark));
  assert.ok(m.fx.some((f) => f.size));
});
test("Queued rewards preserve choices, even after 200 levels", () => {
  const m = duel(),
    a = m.hero;
  a.xp = a.next;
  m.offer();
  const draft = m.choices;
  a.xp = a.next;
  m.offer();
  assert.equal(m.choices, draft);
  assert.equal(m.pending, 2);
  assert.equal(draft[0][0], "Орбита");
  m.choose(0);
  assert.equal(a.orbit, true);
  assert.equal(m.pending, 1);
  m.choose(0);
  for (let i = 0; i < 200; i++) {
    a.xp = a.next;
    m.offer();
    assert.equal(new Set(m.choices).size, 3);
    m.choose(i % 3);
  }
  assert.equal(a.level, 203);
  assert.ok(a.damage > 30);
});
test("Orbit only converts arrows that were fired and expires after exactly two laps", () => {
  const m = duel(),
    [a, b] = m.list;
  Object.assign(a, { x: 1120, orbit: true, count: 3, crit: 0, fire: true });
  Object.assign(b, { x: 1120, y: 966, max: 10000, hp: 10000 });
  m.companions(0.01);
  assert.equal(m.shots.length, 0);
  assert.equal(b.hp, b.max);
  m.shoot(a);
  assert.equal(m.shots.length, 3);
  const dt = (2 * Math.PI) / m.shots[0].spin.rate / 200;
  for (let i = 0; i < 199; i++) m.arrows(dt);
  assert.equal(m.shots.length, 3);
  assert.ok(b.burn > 0);
  assert.equal(m.combo, 3);
  for (let i = 199; i < 399; i++) m.arrows(dt);
  assert.equal(m.shots.length, 3);
  assert.equal(m.combo, 6);
  m.arrows(dt);
  assert.equal(m.shots.length, 0);
});
test("Orbit follows its owner, accelerates and reverses with boomerang", () => {
  const m = duel(),
    a = m.hero;
  Object.assign(a, { x: 1120, orbit: true, velocity: 1.4, returning: true });
  m.shoot(a);
  const s = m.shots[0];
  for (let i = 0; i < 105; i++) {
    a.x += 0.6;
    m.arrows(0.01);
  }
  assert.equal(s.spin.rotation, -1);
  assert.ok(Math.abs(Math.hypot(s.x - a.x, s.y - a.y) - s.spin.radius) < 0.01);
  assert.ok(s.spin.radius < 166);
  for (let i = 0; i < 85; i++) m.arrows(0.01);
  assert.equal(m.shots.length, 0);
});
test("Splash, chain and fragments work together without fragment recursion", () => {
  const m = duel(),
    [a, b] = m.list;
  const other = m.spawn(2, "Второй");
  Object.assign(other, { x: b.x, y: b.y + 105, immune: 0 });
  Object.assign(a, { crit: 0, blast: 1, chain: 1, split: 2 });
  m.shoot(a);
  for (let i = 0; i < 22; i++) m.arrows(1 / 90);
  assert.ok(other.hp < other.max);
  assert.ok(m.fx.some((f) => f.to));
  assert.equal(m.shots.length, 4);
  assert.ok(m.shots.every((s) => s.secondary));
  for (let i = 0; i < 100; i++) m.arrows(1 / 90);
  assert.equal(m.shots.length, 0);
});
test("Barrier deflects a hostile arrow and recharges", () => {
  const m = duel(),
    [a, b] = m.list;
  a.guard = a.shield = 1;
  b.aim = Math.PI;
  m.shoot(b);
  for (let i = 0; i < 33; i++) m.arrows(1 / 90);
  assert.equal(a.shield, 0);
  assert.equal(m.shots[0].owner, a);
  assert.equal(a.hp, a.max);
  m.companions(6.1);
  assert.equal(a.shield, 1);
});
test("A piercing arrow never damages the same target twice", () => {
  const m = duel(),
    [a, b] = m.list;
  a.crit = 0;
  a.pierce = 2;
  m.shoot(a);
  for (let i = 0; i < 48; i++) m.arrows(1 / 90);
  assert.equal(b.hp, b.max - a.damage);
  assert.equal(m.combo, 1);
});
test("Combo adds up to 30% damage, then expires", () => {
  const m = duel(),
    [a, b] = m.list;
  a.crit = 0;
  for (let i = 0; i < 15; i++) m.hit(b, a, 1, true);
  assert.equal(m.comboBonus, 30);
  const hp = b.hp;
  m.hit(b, a, 10, true);
  assert.equal(hp - b.hp, 13);
  m.comboTime = 0.005;
  m.tick(0.01, idle);
  assert.equal(m.comboBonus, 0);
  assert.equal(m.bestCombo, 16);
});
test("A boomerang returns and cannot double hit at the turning point", () => {
  const m = duel(),
    [a, b] = m.list;
  a.returning = true;
  a.crit = 0;
  m.shoot(a);
  for (let i = 0; i < 25; i++) m.arrows(1 / 90);
  assert.ok(m.shots[0].back);
  for (let i = 0; i < 32; i++) m.arrows(1 / 90);
  assert.equal(m.shots.length, 0);
  assert.equal(b.hp, b.max - a.damage);
});
test("Vortex pulls nearby targets toward the impact, without moving the player", () => {
  const m = duel(),
    [a, b] = m.list;
  a.vortex = 1;
  const other = m.spawn(2, "Второй");
  Object.assign(other, { x: b.x, y: b.y + 110, immune: 0 });
  m.shoot(a);
  for (let i = 0; i < 24; i++) m.arrows(1 / 90);
  assert.ok(other.shoveY < 0);
  assert.equal(a.shoveX, 0);
});
test("Fifth-level draft guarantees rarity, and combo-only cards have prerequisites", () => {
  const m = duel(),
    a = m.hero;
  for (let i = 0; i < 200; i++) {
    a.level = 4;
    a.xp = a.next;
    m.choices = [];
    m.pending = 0;
    m.offer();
    assert.ok(m.choices.some((u) => u.tier >= 1));
    assert.ok(m.choices.every((u) => !u[6] || u[6](a)));
  }
  assert.ok(upgrades.every((u) => u.tier >= 0 && u.tier <= 3));
});
test("Human controllers have separate experience, drafts and combo. PvP defeats do not stop the room", () => {
  const m = duel(),
    a = m.hero;
  m.network = true;
  const b = m.replaceSlot(1, true, "Гость");
  Object.assign(b, { x: 1140, y: 800, immune: 0 });
  m.earn(b, 16);
  m.offer(b);
  assert.equal(a.level, 1);
  assert.equal(b.level, 2);
  assert.equal(m.choices.length, 0);
  m.choose(0, b);
  assert.ok(b.orbit && !a.orbit);
  assert.notEqual(a.skills, b.skills);
  b.hp = 15;
  m.shoot(a);
  for (let i = 0; i < 32; i++) m.arrows(1 / 90);
  assert.equal(a.kills, 1);
  assert.equal(b.deaths, 1);
  assert.equal(b.hp, 0);
  assert.equal(a.combo, 1);
  assert.equal(b.combo, 0);
  assert.ok(!m.over);
  b.respawn = 0.005;
  m.tick(0.01, idle);
  assert.equal(b.level, 1);
  assert.ok(b.hp > 0 && !b.orbit);
  assert.equal(a.kills, 1);
  const bot = m.replaceSlot(1, false);
  assert.equal(bot.id, 1);
  assert.equal(m.list.length, 2);
});
test("All 14 playable slots can be humans. Dragons never take a player slot", () => {
  const m = new Match("Тест", () => {});
  for (let i = 1; i < CAPACITY; i++) m.replaceSlot(i, true, "Игрок" + i);
  assert.equal(m.list.filter((a) => a.dragon).length, 3);
  assert.equal(new Set(m.list.filter((a) => !a.id).map((a) => a.slot)).size, CAPACITY);
  for (let i = 1; i < CAPACITY; i++) m.replaceSlot(i, false);
  assert.equal(m.list.filter((a) => a.id && !a.dragon).length, 13);
});
test("Lava damages archers outside bridges, dash and heat resistance work", () => {
  const m = duel(),
    a = m.hero;
  m.list.length = 1;
  for (const y of bridges) for (const side of [0, 1]) assert.ok(!lava(riverX(y, side), y));
  a.x = riverX(490, 0);
  a.y = 490;
  m.tick(0.01, idle);
  const n = a.max - a.hp;
  assert.ok(n > 0);
  a.boots = true;
  m.tick(0.01, idle);
  assert.ok(Math.abs(a.max - a.hp - n * 1.25) < 0.001);
  const hp = a.hp;
  m.tick(0.01, { ...idle, dash: true });
  assert.equal(a.hp, hp);
});
test("Dragons hold position, fire, reward XP and return at their nest", () => {
  const m = new Match("Тест", () => {}),
    d = m.list[CAPACITY],
    a = m.hero;
  m.list = [a, d];
  const x = d.x,
    y = d.y;
  Object.assign(a, { x: x + 156, y, immune: 0 });
  d.delay = 0;
  m.tick(0.01, idle);
  assert.ok(m.shots.length >= 3);
  assert.deepEqual([d.x, d.y], [x, y]);
  m.hit(d, a, 100000, true);
  assert.equal(d.hp, 0);
  assert.equal(a.dragons, 1);
  assert.ok(a.xp >= 42);
  m.offer();
  assert.ok(a.choices.some((u) => u.tier >= 2));
  d.respawn = 0.001;
  m.tick(0.01, idle);
  assert.deepEqual([d.x, d.y], [x, y]);
  assert.equal(d.max, d.hp);
});
test("At level 15 hunters grow, dragons escalate, and warnings give time to move", () => {
  const m = new Match("Тест", () => {}),
    h = m.hero,
    b = m.list[4],
    d = m.list[CAPACITY];
  const hp = b.hp;
  h.level = 15;
  h.huntTimer = 0;
  h.immune = 0;
  m.director(0.1);
  assert.ok(b.elite && b.hp > hp && b.count >= 2);
  assert.equal(m.hazards.length, 3);
  assert.ok(d.hp > 1200);
  m.updateHazards(0.5);
  assert.equal(h.hp, h.max);
  m.updateHazards(0.75);
  assert.ok(h.hp < h.max);
  h.level = 24;
  h.huntTimer = 0;
  m.hazards = [];
  m.director(0.1);
  assert.equal(m.hazards.length, 5);
});
test("A single arrow can trigger a chain, an explosion and a shockwave on orbit", () => {
  const m = duel(),
    [a, b] = m.list,
    extra = m.spawn(2, "Второй");
  Object.assign(a, { orbit: true, x: 1120, y: 800, blast: 1, chain: 1, loop: true, crit: 0 });
  Object.assign(b, { x: 1120, y: 966, max: 1000, hp: 1000 });
  Object.assign(extra, { x: 1220, y: 966, immune: 0 });
  m.shoot(a);
  for (let i = 0; i < 45; i++) m.arrows(1 / 90);
  assert.ok(b.hp < 970 && extra.hp < extra.max - 30);
  assert.ok(m.fx.some((f) => f.to));
});
test("First bot needs six non-critical hits at base damage", () => {
  const m = duel(),
    [a, b] = m.list;
  a.crit = 0;
  for (let i = 0; i < 5; i++) m.hit(b, a, a.damage, true);
  assert.ok(b.hp > 0);
  m.hit(b, a, a.damage, true);
  assert.equal(b.hp, 0);
});
