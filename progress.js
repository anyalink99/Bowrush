"use strict";

const saveKey = (mode) => "bowrush-progress-v1-" + mode;
function readProgress(mode) {
  try {
    return JSON.parse(localStorage.getItem(saveKey(mode)));
  } catch {
    return null;
  }
}
function writeProgress(mode, value) {
  try {
    if (value) localStorage.setItem(saveKey(mode), JSON.stringify(value));
    else localStorage.removeItem(saveKey(mode));
  } catch {}
}

// Match state contains references to actors and a Set of targets for each projectile.
function checkpoint(m) {
  const refs = new Map(m.list.map((actor, index) => [actor, index]));
  refs.set(neutral, -1);
  const encode = (key, value) => {
    if (key === "choices") return value.map((card) => upgrades.indexOf(card));
    if (refs.has(value) && key !== "") return { actorRef: refs.get(value) };
    if (value instanceof Set)
      return { targetRefs: [...value].map((a) => refs.get(a)).filter(Number.isInteger) };
    if (value === Infinity) return { infiniteTTL: true };
    return value;
  };
  return {
    actors: m.list.map((a) => JSON.stringify(a, encode)),
    world: JSON.stringify(
      {
        time: m.time,
        zones: m.zones,
        drops: m.drops,
        shots: m.shots,
        hazards: m.hazards,
        threat: m.threat,
        balanceTime: m.balanceTime,
        network: m.network,
      },
      encode,
    ),
  };
}
function restoreCheckpoint(data, slot, sound) {
  if (data.actors.length !== CAPACITY + nests.length || !data.actors[slot]) throw Error("Incomplete arena");
  const match = Object.create(Match.prototype);
  match.list = data.actors.map(() => ({}));
  const decode = (key, value) => {
    if (key === "choices") return value.map((i) => upgrades[i]).filter(Boolean);
    if (value?.actorRef === -1) return neutral;
    if (Number.isInteger(value?.actorRef)) return match.list[value.actorRef];
    if (value?.targetRefs) return new Set(value.targetRefs.map((i) => match.list[i]));
    if (value?.infiniteTTL) return Infinity;
    return value;
  };
  for (const [i, row] of data.actors.entries()) {
    const a = Object.assign(
      match.list[i],
      { bans: [], exile: 0, reroll: 1, blood: 0 },
      JSON.parse(row, decode),
      { input: idleInput() },
    );
    if (typeof a.orbit === "boolean") a.orbit = Number(a.orbit);
  }
  Object.assign(match, { zones: [] }, JSON.parse(data.world, decode), {
    sound,
    hero: match.list[slot],
    fx: [],
    over: false,
  });
  for (const s of match.shots) if (s.spin) s.spin.laps ??= 2;
  return match;
}
function playerProgress(a) {
  return Object.fromEntries([
    ...Object.entries(a.skills),
    ["bans", a.bans],
    ["cards", a.choices.map((u) => upgrades.indexOf(u))],
    ["exile", a.exile],
    ["reroll", a.reroll],
    ...["level", "xp", "next", "hp", "pending", "kills", "deaths", "dragons", "bestCombo"].map((k) => [
      k,
      a[k],
    ]),
  ]);
}
function restorePlayer(a, saved) {
  if (!saved) return;
  const integer = (key, low, high, fallback = low) =>
    Number.isSafeInteger(saved[key]) ? clamp(saved[key], low, high) : fallback;
  a.level = integer("level", 1, 10000);
  a.next = Math.round(16 + 6 * Math.sqrt(a.level - 1) + Math.min(16, a.level - 1));
  a.xp = integer("xp", 0, a.next - 1);
  a.max += (a.level - 1) * 8;
  for (const key of ["kills", "deaths", "dragons", "bestCombo", "pending"]) a[key] = integer(key, 0, 100000);
  let remaining = a.level - 1;
  for (const card of upgrades) {
    const count = integer(card[0], 0, Math.min(card[2], remaining));
    if (count) a.skills[card[0]] = count;
    for (let i = 0; i < count; i++) card[5](a);
    remaining -= count;
  }
  a.pending = Math.min(remaining, a.pending);
  a.bans = Array.isArray(saved.bans)
    ? [...new Set(saved.bans.filter((n) => disruptive.has(n)))].slice(0, Math.floor(a.level / 10))
    : [];
  a.exile = a.level >= 10 ? integer("exile", 0, 1) : 0;
  a.reroll = integer("reroll", 0, 1, 1);
  if (a.pending && Array.isArray(saved.cards)) {
    const cards = [...new Set(saved.cards.filter(Number.isInteger).map((i) => upgrades[i]))];
    if (
      cards.length === 3 &&
      cards.every((u) => u && !a.bans.includes(u[0]) && rankOf(a, u[0]) < u[2] && (!u[6] || u[6](a)))
    )
      a.choices = cards;
  }
  a.hp = Number.isFinite(saved.hp) && saved.hp > 0 ? clamp(saved.hp, 1, a.max) : a.max;
}
