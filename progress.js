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

// Solo scores restart after defeat. Online kills and deaths persist across respawns and reconnects.
function updateRecords(profile, mode, hero) {
  const online = mode === "online";
  const counter = online ? "onlineKills" : "soloKills";
  const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  const kills = count(hero.kills);
  const deaths = online ? count(hero.deaths) : 0;
  const added = Math.max(0, kills - count(profile[counter]));
  const finished = Math.max(0, deaths - count(profile.onlineDeaths));
  // With exactly one death an old save still contains both scores, even without a run report.
  const current = deaths ? count(hero.lifeKills) : kills;
  const previous = deaths === 1 ? kills - current : count(hero.lastRun?.kills);
  const best = Math.max(profile.best, current, previous);
  const combo = Math.max(profile.combo, count(hero.bestCombo));
  if (!added && !finished && best === profile.best && combo === profile.combo) return false;
  profile.best = best;
  profile.combo = combo;
  profile.total += added;
  profile.games += finished;
  // An older network checkpoint can arrive during a host change. Never count its kills twice.
  if (added) profile[counter] = kills;
  if (finished) profile.onlineDeaths = deaths;
  return true;
}

// Match state contains references to actors and a Set of targets for each projectile.
function checkpoint(m) {
  const refs = new Map(m.list.map((actor, index) => [actor, index]));
  refs.set(neutral, -1);
  const encode = (key, value) => {
    if (key === "choices") return value.map(cardId);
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
        nextTreasure: m.nextTreasure,
        nextRush: m.nextRush,
        rushEnd: m.rushEnd,
        nextPulse: m.nextPulse,
        lastSite: m.lastSite,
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
    if (key === "choices") return value.map(cardById).filter(Boolean);
    if (value?.actorRef === -1) return neutral;
    if (Number.isInteger(value?.actorRef)) return match.list[value.actorRef];
    if (value?.targetRefs) return new Set(value.targetRefs.map((i) => match.list[i]));
    if (value?.infiniteTTL) return Infinity;
    return value;
  };
  for (const [i, row] of data.actors.entries()) {
    const a = Object.assign(
      match.list[i],
      {
        reroll: 1,
        blood: 0,
        lifeKills: 0,
        lifeXP: 0,
        run: runStats(),
        reserve: 0,
        stolen: 0,
        absorbCarry: 0,
        haul: 0,
        haulUntil: 0,
        streak: 0,
        sprintUntil: 0,
        grade: 0,
        hoard: 0,
        damageLog: [],
        recentKills: [],
        revenge: null,
      },
      JSON.parse(row, decode),
      {
        input: idleInput(),
      },
    );
    a.look = !a.look && a.id ? outfitCode(pick(outfits)) : validLook(a.look);
    if (!a.id || a.level > 1) a.next = nextLevelXP(a.level);
    if (typeof a.orbit === "boolean") a.orbit = Number(a.orbit);
    delete a.bans;
    delete a.exile;
    a.chargedAt ??= a.level - Math.max(0, a.pending - 1);
    syncEvolutions(a);
    if (a.pending && !validDraft(a, a.choices)) match.draft(a);
  }
  Object.assign(match, { zones: [] }, JSON.parse(data.world, decode), {
    sound,
    hero: match.list[slot],
    fx: [],
    over: false,
  });
  match.nextRush ??= match.time + 150;
  match.nextTreasure ??= match.time + 48;
  for (const s of match.shots) if (s.spin) s.spin.laps ??= 2;
  return match;
}
function playerProgress(a) {
  // Leaving during the respawn countdown must not revive the defeated build.
  if (a.hp <= 0) return { kills: a.kills, deaths: a.deaths, dragons: a.dragons, bestCombo: a.bestCombo };
  return Object.fromEntries([
    ...Object.entries(a.skills),
    ["chargedAt", a.chargedAt],
    ["cards", a.choices.map(cardId)],

    ["reroll", a.reroll],
    ...[
      "level",
      "xp",
      "lifeXP",
      "stolen",
      "reserve",
      "run",
      "lifeKills",
      "next",
      "hp",
      "pending",
      "kills",
      "deaths",
      "dragons",
      "bestCombo",
    ].map((k) => [k, a[k]]),
  ]);
}
function restorePlayer(a, saved) {
  if (!saved) return;
  const integer = (key, low, high, fallback = low) =>
    Number.isSafeInteger(saved[key]) ? clamp(saved[key], low, high) : fallback;
  a.level = integer("level", 1, 10000);
  a.next = nextLevelXP(a.level);
  a.xp = integer("xp", 0, a.next - 1);
  a.max += (a.level - 1) * 8;
  a.lifeXP = integer("lifeXP", 0, 10000000);
  a.reserve = integer("reserve", 0, a.lifeXP);
  a.stolen = integer("stolen", 0, Math.floor((a.lifeXP * 7) / 10));
  for (const k of Object.keys(a.run)) {
    const value = saved.run?.[k];
    if (k === "victim") a.run.victim = typeof value === "string" ? value.slice(0, 14) : "";
    else if (Number.isFinite(value)) a.run[k] = clamp(value, 0, 1e9);
  }
  a.lifeKills = integer("lifeKills", 0, integer("kills", 0, 100000));
  for (const key of ["kills", "deaths", "dragons", "bestCombo", "pending"]) a[key] = integer(key, 0, 100000);
  let remaining = a.level - 1;
  for (const card of upgrades) {
    const count = integer(card[0], 0, Math.min(card[2], remaining));
    if (count) a.skills[card[0]] = count;
    for (let i = 0; i < count; i++) card[5](a);
    remaining -= count;
  }
  a.pending = Math.min(remaining, a.pending);
  syncEvolutions(a);
  const draftLevel = a.level - Math.max(0, a.pending - 1);
  a.chargedAt = integer("chargedAt", 1, draftLevel, draftLevel);

  a.reroll = integer("reroll", 0, 1, 1);
  if (a.pending && Array.isArray(saved.cards)) {
    const cards = [...new Set(saved.cards.filter(Number.isInteger).map(cardById))];
    if (validDraft(a, cards)) a.choices = cards;
  }
  a.hp = Number.isFinite(saved.hp) && saved.hp > 0 ? clamp(saved.hp, 1, a.max) : a.max;
}
