const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const simulation = fs.readFileSync(path.join(__dirname, "../src/arena.js"), "utf8");
const { Match, blocks, overlap, upgrades, CAPACITY, nests, lava, bridges, riverX, exileCard, exileOptions } =
  vm.runInNewContext(
    simulation +
      "\n({ Match, blocks, overlap, upgrades, CAPACITY, nests, lava, bridges, riverX,exileCard,exileOptions })",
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

test("A dash clears a crate and upgraded arrows still reflect", () => {
  const m = duel(),
    a = m.hero;
  Object.assign(a, { x: 895, y: 703, bounce: 1, aim: Math.PI });
  m.shoot(a);
  for (let i = 0; i < 12; i++) m.arrows(1 / 90);
  assert.ok(m.shots[0].dx > 0);
  assert.equal(m.shots[0].bounces, 0);
  for (let i = 0; i < 18; i++) m.move(a, 1 / 90, { ...idle, x: -1, dash: i === 0 });
  assert.ok(a.x <= 766);
  assert.ok(!blocks.some((b) => overlap(a.x, a.y, 18, b)));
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
  const first = draft[0][0];
  m.choose(0);
  assert.equal(a.skills[first], 1);
  assert.equal(m.pending, 1);
  m.choose(0);
  let ranks = 2;
  for (let i = 0; i < 200; i++) {
    a.xp = a.next;
    m.offer();
    assert.equal(new Set(m.choices).size, 3);
    const card = m.choices[i % 3];
    const remove = card === exileCard ? exileOptions(a)[0] : null;
    ranks += remove ? -a.skills[remove[0]] : 1;
    m.choose(i % 3, a, upgrades.indexOf(remove));
  }
  assert.equal(a.level, 203);
  assert.equal(
    Object.values(a.skills).reduce((x, y) => x + y, 0),
    ranks,
  );
});
test("Orbit only converts arrows that were fired and expires after exactly two laps", () => {
  const m = duel(),
    [a, b] = m.list;
  Object.assign(a, { x: 1120, orbit: 2, count: 3, crit: 0, fire: true });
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
  Object.assign(a, { x: 1120, orbit: 2, velocity: 1.4, returning: true });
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
    assert.ok(m.choices.some((u) => u.tier >= 2));
    assert.ok(m.choices.every((u) => !u[6] || u[6](a)));
  }
  assert.ok(upgrades.every((u) => u.tier >= 0 && u.tier <= 4));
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
  b.choices[0] = upgrades[10];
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
  assert.equal(a.pending, a.level - 1);
  assert.equal(a.pending, 2);
  d.respawn = 0.001;
  m.tick(0.01, idle);
  assert.deepEqual([d.x, d.y], [x, y]);
  assert.equal(d.max, d.hp);
});
test("Rokot retaliates at both side walls, while cover still stops his shots", () => {
  for (const x of [19, 2221]) {
    for (const level of [1, 30]) {
      for (const covered of [false, true]) {
        const m = new Match("Тест", () => {});
        const h = m.hero,
          d = m.list.find((a) => a.name === "Рокот");
        m.list = [h, d];
        Object.assign(h, { x, y: covered ? d.y : 100, level, immune: 0 });
        d.delay = 0;
        m.dragonMind(d);
        assert.equal(m.shots.length, 0);
        m.hit(d, h, 5, true);
        d.delay = 0;
        m.dragonMind(d);
        assert.ok(m.shots.length >= 3);
        for (let i = 0; i < 360; i++) m.arrows(1 / 90);
        assert.equal(h.hp < h.max, !covered);
        assert.equal(m.shots.length, 0);
      }
    }
  }
});
test("The two side dragons keep their original range", () => {
  const m = new Match("Тест", () => {});
  for (const d of m.list.slice(CAPACITY, CAPACITY + 2)) {
    m.launch(d, d, 0);
    assert.equal(m.shots.at(-1).ttl, 1.55);
  }
});
test("Local dragon warnings remain avoidable and require proximity", () => {
  const m = new Match("Тест", () => {}),
    h = m.hero,
    b = m.list[4],
    d = m.list[CAPACITY];
  h.level = 35;
  h.immune = 0;
  m.director(0.1);
  assert.ok(b.elite && b.count >= 2 && b.hp > 170 && d.hp > 1200);
  assert.equal(m.hazards.length, 0);
  d.attacker = h;
  d.rest = 3;
  d.delay = 0;
  d.shotsFired = 2;
  m.dragonMind(d);
  assert.equal(m.hazards.length, 0);
  Object.assign(h, { x: d.x + 156, y: d.y });
  d.delay = 0;
  d.shotsFired = 5;
  m.dragonMind(d);
  assert.equal(m.hazards.length, 1);
  m.updateHazards(1.5);
  assert.equal(h.hp, h.max);
  h.x += 90;
  m.updateHazards(0.2);
  assert.equal(h.hp, h.max);
});
test("Global hunts retain their size and damage at 70% of the original frequency", () => {
  for (const [level, count, interval] of [
    [15, 3, 10],
    [24, 5, 7.75],
    [40, 5, 4],
  ]) {
    const m = new Match("Тест", () => {}),
      h = m.hero;
    m.balanceTime = 1000;
    h.level = 14;
    m.director(60);
    assert.equal(m.hazards.length, 0);
    h.level = level;
    delete h.huntTimer;
    m.director(3 / 0.7 - 0.01);
    assert.equal(m.hazards.length, 0);
    m.director(0.02);
    assert.equal(m.hazards.length, count);
    assert.equal(m.hazards[0].x, h.x);
    assert.equal(m.hazards[0].y, h.y);
    assert.ok(m.hazards.every((z) => z.r === 88 && z.damage === 35 + level * 1.55));
    assert.ok(Math.abs(h.huntTimer - interval / 0.7) < 1e-8);
    m.hazards = [];
    m.director(interval / 0.7 - 0.01);
    assert.equal(m.hazards.length, 0);
    m.director(0.02);
    assert.equal(m.hazards.length, count);
    for (const a of m.list) if (a.dragon) a.hp = 0;
    m.hazards = [];
    m.director(60);
    assert.equal(m.hazards.length, 0);
  }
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

function grant(a, name, n = 1) {
  const u = upgrades.find((c) => c[0] === name);
  for (let i = 0; i < n; i++) {
    a.skills[name] = (a.skills[name] || 0) + 1;
    u[5](a);
  }
}
test("Each orbit rank adds one lap, only rank five unlocks advanced trajectories", () => {
  for (let rank = 1; rank <= 5; rank++) {
    const m = duel(),
      a = m.hero;
    grant(a, "Орбита", rank);
    m.shoot(a);
    const step = (2 * Math.PI) / m.shots[0].spin.rate / 100;
    for (let i = 1; i < 100 * rank; i++) m.arrows(step);
    assert.equal(m.shots.length, 1);
    m.arrows(step);
    assert.equal(m.shots.length, 0);
    assert.equal(upgrades.find((u) => u[0] === "Спираль")[6](a), rank === 5);
  }
});
test("Milestones follow queued levels and a reroll does not consume a level", () => {
  const m = duel(),
    a = m.hero;
  a.level = 20;
  a.pending = 17;
  m.offer();
  for (let i = 4; i <= 20; i++) {
    if (i % 5 === 0) assert.ok(a.choices.some((u) => u.tier >= 2));
    if (i % 10 === 0) assert.ok(a.choices.every((u) => u.tier >= 3));
    if (i < 20) assert.ok(a.choices.every((u) => u.tier < 4));
    assert.equal(a.reroll, i === 4 || i % 5 === 0 ? 1 : 0);
    m.revise(a, -1);
    const version = a.version;
    m.revise(a, -1);
    assert.equal(a.version, version);
    assert.equal(a.pending, 21 - i);
    m.choose(1);
  }
});
test("Seventh drafts reserve one action at most and keep two upgrades through rerolls", () => {
  const names = ["Орбита", "Бумеранг", "Наведение", "Вихрь"];
  for (const level of [7, 14, 21, 35, 70])
    for (let n = 0; n <= 4; n++) {
      const m = duel(),
        a = m.hero;
      grant(a, "Залп");
      for (const name of names.slice(0, n)) grant(a, name);
      a.level = level + 1;
      a.pending = 2;
      m.offer();
      for (let j = 0; j < 2; j++) {
        assert.equal(a.choices.length, 3);
        assert.equal(a.choices.filter((u) => u === exileCard).length, Math.min(n, 1));
        assert.equal(exileOptions(a).length, n);
        assert.ok(a.choices.slice(1).every((u) => upgrades.includes(u)));
        assert.equal(new Set(a.choices).size, 3);
        m.revise(a, -1);
      }
      m.choose(1);
      assert.equal(a.pending, 1);
      assert.ok(!a.choices.includes(exileCard));
      for (const name of names.slice(0, n)) assert.ok(a.skills[name]);
    }
});
test("All 13 disruptive skills are accessible from one list, and a normal choice leaves them intact", () => {
  const m = duel(),
    a = m.hero;
  for (const name of [
    "Орбита",
    "Бумеранг",
    "Наведение",
    "Вихрь",
    "Гравитация",
    "Чёрная дыра",
    "Гигантизм",
    "Спираль",
    "Двойная орбита",
    "Стеклянная пушка",
    "Пулемёт",
    "Колосс",
    "Сингулярность",
  ])
    grant(a, name);
  a.level = 28;
  a.pending = 1;
  m.offer();
  assert.equal(exileOptions(a).length, 13);
  assert.equal(a.choices.filter((u) => u === exileCard).length, 1);
  const owned = Object.keys(a.skills);
  m.choose(2);
  assert.equal(a.pending, 0);
  assert.ok(owned.every((name) => a.skills[name] >= 1));
});
test("Exile removes all ranks, disables dependent evolutions and allows reacquisition", () => {
  const m = duel(),
    a = m.hero;
  grant(a, "Орбита", 5);
  grant(a, "Молния", 2);
  grant(a, "Тесла", 2);
  grant(a, "Гравитация");
  m.shoot(a);
  a.level = 14;
  a.pending = 1;
  m.offer();
  m.choose(0);
  m.choose(0, a, 11); // Owned but not disruptive
  m.choose(0, a, 13); // Disruptive but not owned
  assert.equal(a.pending, 1);
  assert.equal(a.orbit, 5);
  m.choose(0, a, 10);
  assert.equal(a.orbit, 0);
  assert.equal(a.skills["Орбита"], undefined);
  assert.equal(a.pending, 0);
  assert.equal(a.tesla, 0);
  assert.ok(!a.gravity);
  assert.equal(a.skills["Тесла"], 2);
  assert.ok(!m.shots.some((s) => s.spin));
  for (let i = 1; i <= 3; i++) {
    a.level++;
    a.pending = 1;
    a.choices = [upgrades[10]];
    m.choose(0);
    assert.equal(a.orbit, i);
    assert.equal(a.tesla, i === 3 ? 2 : 0);
    assert.ok(a.gravity);
  }
});
test("Exiling a health modifier preserves the fraction of HP", () => {
  const m = duel(),
    a = m.hero;
  grant(a, "Колосс");
  a.level = 28;
  a.hp = a.max * 0.5;
  a.pending = 1;
  m.offer();
  m.choose(
    0,
    a,
    upgrades.findIndex((u) => u[0] === "Колосс"),
  );
  assert.equal(a.max, 155);
  assert.equal(a.hp, 77.5);
});
test("Redrawing the same milestone does not restore a spent charge", () => {
  const m = duel(),
    a = m.hero;
  a.level = 10;
  a.pending = 1;
  m.offer();
  m.revise(a, -1);
  a.choices = [];
  m.offer();
  assert.equal(a.reroll, 0);
});
test("Double kills heal once per pair inside the two second window", () => {
  const m = duel(),
    [a, b] = m.list;
  grant(a, "Второе дыхание");
  a.max = 400;
  a.hp = 40;
  for (const time of [0, 2.1, 4, 4.2]) {
    b.hp = 1;
    m.time = time;
    m.hit(b, a, 2);
  }
  assert.equal(a.hp, 40 + 24 + 100);
});
test("Dash produces orbit nova, healing, knockback and a temporary archer", () => {
  const m = duel(),
    [a, b] = m.list;
  for (const name of ["Нова", "Орбита", "Сатурн", "Перевязка", "Таран", "Теневой след"]) grant(a, name);
  a.hp = 20;
  b.x = a.x + 80;
  for (let i = 0; i < 16; i++) m.move(a, 0.01, { ...idle, x: 1, dash: i === 0 });
  assert.ok(a.hp > 20 && b.hp < b.max && a.shadowPos);
  assert.equal(m.shots.length, 12);
  assert.ok(m.shots.every((s) => s.spin?.laps === 1));
  m.time = 4;
  m.companions(0.01);
  assert.equal(a.shadowPos, null);
});
test("All 14 evolutions require every ingredient at the specified rank", () => {
  const m = duel();
  const recipes = upgrades.filter((u) => u.evolution);
  assert.equal(recipes.length, 14);
  for (const u of recipes) {
    const a = duel().hero;
    for (const [name, n] of Object.entries(u.requirements)) grant(a, name, n);
    assert.ok(u[6](a));
    for (const name of u.needs) {
      a.skills[name]--;
      assert.ok(!u[6](a), u[0] + " / " + name);
      a.skills[name]++;
    }
  }
  const mythics = upgrades.filter((u) => u.tier === 4);
  assert.equal(mythics.length, 5);
  assert.ok(mythics.every((u) => !u[6](m.hero)));
  m.hero.level = 20;
  assert.ok(mythics.every((u) => u[6](m.hero)));
});
test("Bots learn real cards, use on-hit effects, and at most two target the same player", () => {
  const m = new Match("test", () => {}),
    a = m.hero;
  a.level = 20;
  m.director(0.1);
  const bots = m.list.filter((v) => v.id && !v.dragon);
  for (const b of bots) {
    assert.ok(b.level >= 16);
    const ranks = Object.values(b.skills).reduce((x, y) => x + y, 0);
    assert.ok(ranks > 0 && ranks <= b.level - 1);
    b.x = a.x + 160;
    b.y = a.y;
    b.brain = 0;
    b.enemy = null;
    b.immune = 0;
  }
  m.list = [a, ...bots.slice(0, 3)];
  bots[1].x = a.x - 160;
  bots[2].x = a.x;
  bots[2].y = a.y + 160;
  for (const b of bots.slice(0, 3)) m.bot(b, 0.01);
  assert.equal(bots.filter((b) => b.enemy === a).length, 2);
  const b = bots[0];
  Object.assign(b, { split: 1, blast: 0, bust: false });
  m.proc({ owner: b, dx: 1, dy: 0, power: 1 }, a);
  assert.ok(m.shots.some((s) => s.secondary && s.owner === b));
});
const updateRecords = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../src/progress.js"), "utf8") + "\nupdateRecords",
);
test("Menu records count resumed runs once, with separate solo and online counters", () => {
  const profile = { best: 2, games: 1, total: 2, combo: 5 };
  const solo = { kills: 4, bestCombo: 3 };
  const online = { kills: 8, lifeKills: 3, deaths: 2, bestCombo: 9 };
  assert.ok(updateRecords(profile, "solo", solo));
  assert.ok(updateRecords(profile, "online", online));
  const restored = JSON.parse(JSON.stringify(profile));
  assert.equal(updateRecords(restored, "solo", solo), false);
  assert.equal(updateRecords(restored, "online", online), false);
  assert.equal(restored.best, 4);
  assert.equal(restored.games, 3);
  assert.equal(restored.total, 14);
  assert.equal(restored.combo, 9);
  updateRecords(restored, "solo", { ...solo, kills: 5 });
  assert.equal(restored.total, 15);
});
test("Online records survive a respawn between saves and a host rollback", () => {
  const profile = { best: 0, games: 0, total: 0, combo: 0 };
  const before = { kills: 8, lifeKills: 8, deaths: 0 };
  const after = { kills: 12, lifeKills: 2, deaths: 1, lastRun: { kills: 10 } };
  updateRecords(profile, "online", before);
  updateRecords(profile, "online", after);
  assert.equal(updateRecords(profile, "online", before), false);
  assert.equal(updateRecords(profile, "online", after), false);
  assert.equal(profile.best, 10);
  assert.equal(profile.games, 1);
  assert.equal(profile.total, 12);
});
test("A legacy online save with one respawn can recover both life scores", () => {
  const profile = { best: 1, games: 1, total: 1, combo: 1 };
  updateRecords(profile, "online", { kills: 16, lifeKills: 5, deaths: 1, bestCombo: 3 });
  assert.equal(profile.best, 11);
  assert.equal(profile.games, 2);
  assert.equal(profile.total, 17);
});
test("Checkpoints and online progression keep trajectories, draft and exile state", () => {
  const api = vm.runInNewContext(
    simulation +
      "\n" +
      fs.readFileSync(path.join(__dirname, "../src/progress.js"), "utf8") +
      "\n({Match,checkpoint,restoreCheckpoint,playerProgress,restorePlayer})",
  );
  const m = new api.Match("test", () => {}),
    a = m.hero;
  grant(a, "Орбита", 5);
  grant(a, "Молния", 2);
  grant(a, "Тесла");
  Object.assign(a, { level: 14, pending: 1, reroll: 0, lifeXP: 750, reserve: 200, stolen: 5 });
  m.nextRush = 300;
  m.offer();
  m.shoot(a);
  m.zone(a, a, "void", 90, 1);
  const w = api.restoreCheckpoint(JSON.parse(JSON.stringify(api.checkpoint(m))), 0, () => {});
  assert.equal(w.nextRush, 300);
  assert.equal(w.hero.reserve, 200);
  assert.equal(w.shots[0].spin.laps, 5);
  assert.equal(w.shots[0].owner, w.hero);
  assert.equal(w.zones[0].source, w.hero);
  w.tick(0.01, idle);
  const b = m.replaceSlot(1, true, "guest");
  api.restorePlayer(b, api.playerProgress(a));
  assert.equal(b.orbit, 5);
  assert.equal(b.tesla, 1);
  assert.equal(b.reserve, 200);
  assert.equal(b.stolen, 5);
  assert.equal(b.chargedAt, 14);
  assert.equal(b.choices[0][0], "Изгнать навык");
  assert.equal(w.choices[0][0], "Изгнать навык");
  assert.equal(b.reroll, 0);
  assert.equal(b.choices.length, 3);
});

test("Bots strafe without vibrating between adjacent frames on bridges or against a wall", () => {
  for (const [x, y, enemyX, enemyY, stance, turn] of [
    [661, 1300, 527, 1190, 1, -1],
    [224.66, 926, 224.66, 1221, 2, 1],
  ]) {
    const m = duel(),
      [hero, b] = m.list;
    Object.assign(hero, { x: enemyX, y: enemyY });
    Object.assign(b, { x, y, stance, turn, enemy: hero, brain: 10, delay: 10, speed: 154 });
    let dx = 0,
      dy = 0,
      flips = 0;
    for (let i = 0; i < 45; i++) {
      const prevX = b.x,
        prevY = b.y;
      m.move(b, 1 / 90, idle);
      if (dx * (b.x - prevX) + dy * (b.y - prevY) < -0.01) flips++;
      dx = b.x - prevX;
      dy = b.y - prevY;
      assert.ok(!lava(b.x, b.y));
    }
    assert.ok(flips <= 1, "Repeated reversals: " + flips);
    assert.ok(Math.hypot(b.x - x, b.y - y) > 30, "The bot must also make progress");
  }
});
test("Bots can approach every bridge from both sides without oscillating or stepping in lava", () => {
  const m = duel(),
    [hero, b] = m.list;
  hero.hp = 0;
  for (const side of [0, 1])
    for (const dir of [-1, 1])
      for (const y of bridges)
        for (const delta of [-120, 0, 120]) {
          const x = riverX(y + delta, side) - dir * 112;
          if (blocks.some((w) => overlap(x, y + delta, 18, w))) continue;
          const goal = { x: riverX(y, side) + dir * 148, y };
          Object.assign(b, {
            x,
            y: y + delta,
            speed: 162,
            brain: 10,
            goal,
            driveX: null,
            driveY: null,
            slide: null,
            crossing: null,
          });
          let dx = 0,
            dy = 0;
          for (let i = 0; i < 450 && Math.hypot(b.x - goal.x, b.y - y) > 23; i++) {
            const prevX = b.x,
              prevY = b.y;
            m.move(b, 1 / 90, idle);
            assert.ok(!lava(b.x, b.y));
            assert.ok(dx * (b.x - prevX) + dy * (b.y - prevY) >= -0.01);
            dx = b.x - prevX;
            dy = b.y - prevY;
          }
          assert.ok(Math.hypot(b.x - goal.x, b.y - y) <= 23);
        }
});
test("Bots turn at a bounded speed and fire along their visible heading", () => {
  const m = duel(),
    [a, b] = m.list;
  b.aim = 0;
  b.delay = 0;
  b.brain = 0;
  const dt = 1 / 90;
  for (let i = 0; i < 100 && !m.shots.length; i++) {
    const prev = b.aim;
    a.vy = i < 10 ? 830 : 0;
    m.bot(b, dt);
    const change = b.aim - prev;
    assert.ok(Math.abs(Math.atan2(Math.sin(change), Math.cos(change))) <= 6.5 * dt + 1e-8);
    if (i < 20) assert.equal(m.shots.length, 0);
  }
  assert.equal(m.shots.length, 1);
  assert.ok(Math.abs(Math.sin(b.aim) - m.shots[0].dy / m.shots[0].speed) < 1e-8);
  assert.ok(Math.cos(b.aim) < -0.98);
});
test("Small differences in target distance do not make a bot change its mind", () => {
  const m = duel(),
    [a, b] = m.list;
  const other = m.spawn(2, "Other");
  Object.assign(other, { x: b.x + 180, y: b.y, immune: 0 });
  b.enemy = a;
  b.brain = 0;
  m.bot(b, 0.01);
  assert.equal(b.enemy, a);
  other.x = b.x + 80;
  b.brain = 0;
  m.bot(b, 0.01);
  assert.equal(b.enemy, other);
});

test("Large volleys and fragments never retire earlier player or bot projectiles", () => {
  const m = duel();
  for (const a of m.list) {
    a.orbit = 5;
    a.count = 7;
    for (let i = 0; i < 32; i++) m.shoot(a);
    for (let i = 0; i < 96; i++) m.launch(a, a, i / 15, 0.5, true);
  }
  const first = m.shots[0];
  assert.equal(m.shots.length, 640);
  assert.ok(m.shots.every((s) => s.ttl > 0));
  for (let i = 0; i < 5; i++) m.arrows(1 / 90);
  assert.equal(m.shots.length, 640);
  assert.ok(m.shots.includes(first));
  assert.ok(first.spin.angle > 0);
});
test("A five-lap orbit retains every arrow until the final revolution even beyond the old cap", () => {
  const m = duel(),
    a = m.hero;
  m.list.length = 1;
  Object.assign(a, { x: 1120, y: 800, orbit: 5, intercept: 1 });
  for (let i = 0; i < 200; i++) m.launch(a, a, i * 0.02);
  const dt = (2 * Math.PI) / m.shots[0].spin.rate / 60;
  for (let i = 0; i < 299; i++) m.arrows(dt);
  assert.equal(m.shots.length, 200);
  m.arrows(dt);
  assert.equal(m.shots.length, 0);
});
test("Orbit interception still works across a spatial cell boundary", () => {
  const m = duel(),
    [a, b] = m.list;
  Object.assign(a, { x: 1020, orbit: 1, intercept: 1 });
  m.launch(a, a, 0);
  m.launch(b, { x: 1033, y: a.y }, Math.PI);
  m.arrows(1 / 90);
  assert.equal(m.shots.length, 1);
  assert.equal(m.shots[0].owner, a);
  assert.ok(a.blockAt > 0);
});

const { bounty, multiBonus, levelReward, nextLevelXP, hoardLimit, evolutionCards, treasureSites } =
  vm.runInNewContext(
    simulation + "\n({bounty,multiBonus,levelReward,nextLevelXP,hoardLimit,evolutionCards,treasureSites})",
  );
function floorXP(m) {
  return m.drops.reduce((sum, d) => sum + (d.type === "gem" ? d.value : 0), 0);
}
test("Reward thresholds apply between levels, across lives and inside a four second window", () => {
  assert.deepEqual([-20, -10, -5, 0, 5, 10, 20, 30].map(levelReward), [0.5, 0.5, 0.75, 1, 1.5, 2, 3, 3]);
  assert.deepEqual([4, 5, 10, 20, 35, 45].map(bounty), [0, 0.25, 0.5, 1, 1.5, 1.5]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(multiBonus), [0, 0.25, 0.5, 0.75, 1, 1]);
  const m = duel(),
    [a, b] = m.list;
  const cues = [];
  m.sound = (key) => cues.push(key);
  for (const [time, n] of [
    [0, 1],
    [2, 2],
    [4, 3],
    [4.1, 3],
    [9, 1],
  ]) {
    m.time = time;
    Object.assign(b, { hp: b.max, immune: 0 });
    m.hit(b, a, 999);
    assert.equal(a.multi, n);
  }
  assert.equal(cues.filter((v) => v === "multi").length, 3);
  assert.equal(a.lifeKills, 5);
  assert.equal(a.combo, 0);
  assert.equal(a.lifeXP, a.xp);
  m.respawnActor(a);
  assert.equal(a.lifeKills + a.lifeXP, 0);
  assert.equal(a.kills, 5);
});
test("A victim drops 70% earned XP, no skills and a separate bounded kill award", () => {
  function reward(level, grade, lifeKills, lifeXP, gap = 0) {
    const m = duel(),
      [a, b] = m.list;
    Object.assign(a, { level, next: nextLevelXP(level) });
    Object.assign(b, { level: level + gap, grade, lifeKills, lifeXP });
    grant(b, "Орбита");
    m.hit(b, a, 999);
    assert.equal(a.orbit, 0);
    assert.equal(floorXP(m), Math.floor((lifeXP * 7) / 10));
    return a.xp;
  }
  assert.equal(reward(1, 0, 0, 0), 3);
  const plain = reward(40, 0, 0, 0);
  assert.ok(plain > 5);
  assert.ok(reward(40, 0, 0, 900) === plain);
  assert.ok(reward(40, 0, 10, 0) > plain);
  assert.ok(reward(40, 0, 0, 0, 5) > plain);
  assert.ok(reward(40, 0, 0, 0, -5) < plain);
  assert.ok(reward(40, 4, 35, 99999, 20) <= nextLevelXP(40) * 0.4);
  assert.ok(reward(1, 4, 35, 99999, 50) < 16);
});
test("Gem bursts conserve every denomination off lava, bounce, settle and protect valuable drops", () => {
  const m = duel();
  m.scatter({ x: riverX(600, 0), y: 600 }, 26);
  assert.deepEqual(
    Array.from(m.drops, (d) => d.value),
    [15, 7, 3, 1],
  );
  assert.equal(floorXP(m), 26);
  for (let i = 0; i < 80; i++) m.animateLoot(1 / 90);
  assert.ok(
    m.drops.every((d) => !d.flight && !lava(d.x, d.y) && !blocks.some((b) => overlap(d.x, d.y, 12, b))),
  );
  for (let i = 0; i < 300; i++) m.drop(m.hero, "gem");
  assert.ok(m.drops.length <= 210);
  assert.ok(m.drops.some((d) => d.value === 15));
});
test("Assists count real HP in the last six seconds and never reward a replacement", () => {
  const m = duel(),
    [a, b] = m.list;
  const c = m.spawn(2, "C"),
    d = m.spawn(3, "D");
  Object.assign(b, { level: 16, grade: 2, hp: 100 });
  Object.assign(a, { level: 16, next: nextLevelXP(16) });
  m.hit(b, c, 50);
  m.time = 6.01;
  m.hit(b, d, 40);
  m.hit(b, a, 10000);
  assert.equal(c.xp, 0);
  assert.ok(d.xp > 0 && d.xp < a.xp);
  assert.equal(a.kills, 1);
  assert.equal(d.kills, 0);
  assert.equal(a.xp + d.xp + floorXP(m), 11);
  m.respawnActor(b);
  b.immune = 0;
  m.hit(b, c, 100);
  const newcomer = m.replaceSlot(2, true, "new");
  m.hit(b, a, 10000);
  assert.equal(newcomer.xp, 0);
});
test("PvP revenge remembers slot zero, heals, doubles direct XP once and clears on departure", () => {
  const m = duel(),
    a = m.hero;
  m.network = true;
  const b = m.replaceSlot(1, true, "B");
  b.immune = 0;
  m.hit(b, a, 1000);
  m.respawnActor(b);
  assert.equal(b.revenge, 0);
  b.hp = 30;
  m.hit(a, b, 1000);
  assert.equal(b.revenge, null);
  assert.equal(b.xp, 10);
  assert.equal(b.hp, 30 + 6 + b.max * 0.2);
  m.respawnActor(a);
  assert.equal(a.revenge, 1);
  m.replaceSlot(1, false);
  assert.equal(a.revenge, null);
});
test("Dragons bank time and human kills then release their entire hoard", () => {
  const m = new Match("test", () => {}),
    a = m.hero,
    d = m.list[CAPACITY];
  m.drops = [];
  m.network = true;
  a.immune = 0;
  m.treasure(5);
  assert.equal(d.hoard, 1);
  m.hit(a, d, 500);
  assert.equal(d.hoard, 8);
  m.respawnActor(a);
  m.drops = [];
  m.treasure(300);
  assert.equal(d.hoard, hoardLimit);
  m.hit(d, a, 1e6);
  assert.equal(a.xp, 42);
  assert.equal(floorXP(m), 14 + hoardLimit);
  assert.equal(d.hoard, 0);
  m.respawnActor(d);
  assert.equal(d.hoard, 0);
});
test("A cache draws bots during combat and leaves no inaccessible crystals", () => {
  const m = duel(),
    [a, b] = m.list;
  for (const d of treasureSites) assert.ok(!lava(d.x, d.y) && !blocks.some((w) => overlap(d.x, d.y, 14, w)));
  m.time = 48;
  m.treasure(0.01);
  assert.equal(floorXP(m), 13);
  assert.ok(m.drops.every((d) => d.site));
  m.drops = [];
  m.drop({ x: b.x + 120, y: b.y }, "gem", 7, { site: true });
  m.bot(b, 0.01);
  assert.equal(b.enemy, a);
  assert.ok(b.vx > 0.9);
});
test("Only a trailing human gets a tapered online bonus, including single gems", () => {
  const m = duel(),
    [a, b] = m.list;
  b.level = 30;
  assert.equal(m.catchUp(a), 0);
  m.network = true;
  assert.equal(m.catchUp(a), 0.5);
  m.earn(a, 1);
  m.earn(a, 1);
  assert.equal(a.xp, 3);
  a.level = 20;
  assert.ok(m.catchUp(a) > 0 && m.catchUp(a) < 0.5);
  a.level = 26;
  assert.equal(m.catchUp(a), 0);
  a.level = 50;
  assert.equal(m.catchUp(b), 0);
});
test("Alchemy uses full-health hearts for blood shield first, then XP", () => {
  const m = duel(),
    a = m.hero;
  m.list = [a];
  m.drop(a, "heart");
  m.tick(0.01, idle);
  assert.ok(m.drops.some((d) => d.type === "heart"));
  grant(a, "Алхимия");
  a.bloodShield = 1;
  a.rest = 1;
  m.tick(0.01, idle);
  assert.equal(a.blood, 32);
  assert.equal(a.xp, 0);
  m.drop(a, "heart");
  m.tick(0.01, idle);
  assert.equal(a.blood, a.max * 0.25);
  assert.equal(a.xp, 0);
  m.drop(a, "heart");
  m.tick(0.01, idle);
  assert.equal(a.xp, 3);
});
test("Two successful bots earn champion builds but cannot both become legends", () => {
  const m = new Match("test", () => {});
  m.threat = 35;
  const bots = [m.list[4], m.list[8]];
  for (const b of bots) {
    b.lifeKills = 6;
    m.scaleOpponent(b);
    assert.ok(evolutionCards.filter((u) => b[u.key] && u[6](b)).length >= 3);
    assert.equal(
      Object.values(b.skills).reduce((s, n) => s + n, 0),
      b.level - 1,
    );
    assert.equal(b.lifeXP, 0);
  }
  assert.equal(bots[0].grade, 4);
  assert.equal(bots[1].grade, 3);
  bots[0].hp = 0;
  m.scaleOpponent(bots[1]);
  assert.equal(bots[1].grade, 4);
  m.respawnActor(bots[0]);
  assert.ok(bots[0].grade < 4);
});

test("Mixed hunts with two caches stay close to the previous level curve through 100 kills", () => {
  // Same opponent rotation and uptake as the reference run on 7225e8f.
  const baseline = new Map([
    [10, 5.14],
    [30, 11.03],
    [60, 18.47],
    [100, 27.23],
  ]);
  const sums = new Map([...baseline.keys()].map((k) => [k, 0]));
  const seeded = Object.create(Math);
  let seed = 1;
  seeded.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const Arena = vm.runInNewContext(simulation + "\nMatch", { Math: seeded });
  for (let run = 0; run < 8; run++) {
    const m = new Arena("Pace", () => {}),
      a = m.hero;
    for (let i = 1; i <= 100; i++) {
      const b = m.list[1 + ((i * 3 + run) % 13)];
      m.time += i % 6 ? 8 : 2;
      m.threat = a.level + Math.min(5, Math.floor(a.kills / 12));
      m.respawnActor(b);
      b.lifeKills = i % 17 === 0 ? 5 : i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      b.lifeXP = b.lifeKills * 8 + 4;
      m.scaleOpponent(b);
      b.immune = 0;
      m.drops = [];
      m.fx = [];
      m.hit(b, a, 1e8);
      // Five ambient gems per kill, two in three loot piles, one cache per 35 kills.
      m.earn(a, 5);
      if (i % 3) for (const d of m.drops) if (d.type === "gem") m.collect(a, d);
      m.absorb(a, i % 6 ? 8 : 2);
      if (i % 35 === 0) {
        m.drops = [];
        m.nextTreasure = m.time;
        m.treasure(0);
        m.earn(a, floorXP(m));
      }
      m.offer();
      a.pending = 0;
      a.choices = [];
      if (sums.has(i)) sums.set(i, sums.get(i) + (a.level + a.xp / a.next) / 8);
    }
  }
  for (const [kills, old] of baseline) {
    const mean = sums.get(kills);
    assert.ok(Math.abs(mean - old) < 0.06 * old, kills + " kills gave level " + mean);
  }
});

test("A full 1000 → 700 → 490 inheritance survives death before absorption", () => {
  const m = duel(),
    [a, b] = m.list;
  m.network = true;
  a.lifeXP = 1000;
  const dragon = m.spawn(CAPACITY, "Dragon");
  dragon.dragon = true;
  m.hit(a, dragon, 1e6);
  assert.equal(floorXP(m), 700);
  assert.equal(a.lastRun.lost, 700);
  m.respawnActor(a);
  assert.equal(a.lifeXP, 0);
  grant(b, "Алчность");
  for (const d of m.drops) if (d.type === "gem") m.collect(b, d);
  assert.equal(a.grave.carrier, b.slot);
  assert.equal(b.lifeXP, 700);
  assert.equal(b.reserve, 700);
  assert.equal(b.xp, 0);
  m.absorb(b, 10);
  assert.ok(b.xp < b.next);
  assert.equal(b.lifeXP, 700);
  m.drops = [];
  m.hit(b, a, 1e6);
  assert.equal(floorXP(m), 490);
  assert.equal(a.grave.expiry, 0);
  assert.equal(a.run.prize, a.xp + 490);
});
test("No XP is minted by automatic bot training, pickpocket or assist multipliers", () => {
  const m = duel(),
    [a, b] = m.list;
  m.threat = 45;
  m.scaleOpponent(b);
  assert.ok(b.level > 25);
  assert.equal(b.lifeXP, 0);
  grant(a, "Карманник");
  b.lifeXP = 200;
  b.immune = 0;
  for (let i = 0; i < 500 && !b.stolen; i++) m.hit(b, a, 0.01, true);
  assert.equal(b.stolen, 7);
  assert.equal(floorXP(m), 7);
  m.hit(b, a, 1e9);
  assert.equal(floorXP(m), 140);
  m.respawnActor(b);
  assert.equal(b.reserve + b.lifeXP + b.stolen, 0);
});
test("A rush has five pulses over 20 seconds, miners chain pickups and greed only buffs fresh XP", () => {
  const m = duel(),
    a = m.hero;
  m.time = m.nextRush;
  for (let i = 0; i <= 20; i++) {
    m.treasure(1);
    if (i === 0) assert.equal(m.rushEnd, m.time + 20);
    m.time++;
  }
  assert.equal(floorXP(m), 35 + 13);
  grant(a, "Старатель");
  grant(a, "Алчность");
  assert.equal(a.max, 124);
  for (let i = 0; i < 3; i++) m.collect(a, { value: 4 });
  assert.equal(a.haul, 15);
  assert.ok(a.sprintUntil > m.time);
  m.time += 3;
  m.collect(a, { value: 300, legacy: true });
  assert.equal(a.haul, 300);
  assert.equal(a.lifeXP, 315);
  assert.equal(a.xp, 15);
});
test("A bounty hunter recovers HP and dash on a wanted kill", () => {
  const m = duel(),
    [a, b] = m.list;
  grant(a, "Охотник за головами");
  a.dashWait = 2;
  a.hp = 20;
  b.lifeKills = 5;
  m.hit(b, a, 1e5);
  assert.equal(a.dashWait, 0);
  assert.equal(a.hp, 26 + a.max * 0.18);
});
test("Large piles conserve XP and use a bounded number of gem stacks", () => {
  const m = duel();
  m.scatter(m.hero, 999999, false, true);
  assert.equal(floorXP(m), 999999);
  assert.ok(m.drops.length < 40);
  assert.ok(m.drops.every((d) => d.legacy));
});
test("A primary projectile can only count once towards accuracy", () => {
  const m = duel(),
    [a, b] = m.list;
  a.pierce = 3;
  const c = m.spawn(2, "C");
  Object.assign(c, { x: b.x + 35, y: b.y, immune: 0 });
  m.launch(a, a, 0);
  for (let i = 0; i < 40; i++) m.arrows(0.01);
  assert.equal(a.run.shots, 1);
  assert.equal(a.run.hits, 1);
  assert.ok(a.run.damage > a.run.peak);
  assert.equal(a.run.damage, b.run.taken + c.run.taken);
});

test("Magnet draws inheritance from outside the normal radius and does not apply greed", () => {
  const m = duel(),
    [a, b] = m.list;
  b.brain = 100;
  b.delay = 100;
  b.goal = b;
  Object.assign(a, { x: 1120, y: 800 });
  Object.assign(b, { x: 400, y: 800 });
  m.drop({ x: 1120, y: 685 }, "gem", 35, { legacy: true });
  m.tick(1 / 90, idle);
  assert.equal(m.drops[0].y, 685);
  grant(a, "Магнит");
  grant(a, "Алчность");
  for (let i = 0; i < 20; i++) m.tick(1 / 90, idle);
  assert.equal(a.reserve, 35);
  assert.equal(a.lifeXP, 35);
  assert.equal(a.xp, 0);
});
test("All ten outfit presets are valid, invalid remote looks fall back to the default", () => {
  const { outfits, validLook, outfitCode } = vm.runInNewContext(
    simulation + "\n({outfits,validLook,outfitCode})",
  );
  const codes = outfits.map(outfitCode);
  assert.equal(new Set(codes).size, 10);
  for (const code of codes) assert.equal(validLook(code), code);
  for (const value of [null, {}, "fff", codes[0] + "!"]) assert.equal(validLook(value), codes[0]);
  const m = new Match("ninja", () => {});
  assert.equal(new Set(m.list.slice(0, CAPACITY).map((a) => a.name.toLowerCase())).size, CAPACITY);
});
