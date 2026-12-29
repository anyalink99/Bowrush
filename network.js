"use strict";

let link = null;
let networkLibrary;
const searchTime = 1500;

function stopLink() {
  const session = link;
  link = null;
  if (!session) return;
  clearInterval(session.timer);
  if (session.room) Promise.resolve(session.room.leave()).catch(() => {});
}

function transmit(session, id, data) {
  return session.channel.send(data, { target: id }).catch(() => {});
}
function sendNet(data) {
  if (link?.peer && !link.host) return transmit(link, link.peer, data);
}

function loadNetwork() {
  if (!networkLibrary)
    networkLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/trystero.min.js";
      script.onload = resolve;
      script.onerror = () => {
        networkLibrary = null;
        reject(Error("Trystero"));
      };
      document.head.append(script);
    });
  return networkLibrary;
}

async function publicPlay(shard = 0) {
  stopLink();
  const session = (link = {
    shard,
    token: crypto.randomUUID?.() || Math.random().toString(36).slice(2),
    known: new Map(),
    peers: new Map(),
    joined: performance.now(),
    sent: 0,
    checkpointAt: 0,
    version: -1,
    host: false,
    progress: match?.network ? playerProgress(match.hero) : readProgress("online"),
  });
  setNetworkStatus("Поиск арены…");
  try {
    await loadNetwork();
    if (link !== session) return;
    session.room = Trystero.joinRoom({ appId: "bowrush-public-v2", identity: "none" }, "arena-" + shard);
    session.channel = session.room.makeAction("bowrush");
    session.channel.onMessage((data, { peerId }) => receiveNetwork(session, peerId, data));
    session.room.onPeerJoin(({ peerId }) => announce(session, peerId));
    session.room.onPeerLeave(({ peerId }) => forgetPeer(session, peerId));
    session.timer = setInterval(() => maintainRoom(session), 350);
  } catch {
    if (link !== session) return;
    // Keep an online-mode run available while attempting to reconnect.
    becomeHost(session);
    setNetworkStatus("Нет связи · боты");
  }
}

function setNetworkStatus(message) {
  const element = document.querySelector("#networkStatus");
  if (element) element.textContent = message;
  const badge = document.querySelector("#networkBadge");
  if (badge && badge.textContent !== message) badge.textContent = message;
}
function announce(session, id) {
  transmit(session, id, {
    presence: {
      token: session.token,
      host: session.host,
      free: session.host && session.peers.size < CAPACITY - 1,
    },
  });
}

function forgetPeer(session, id) {
  if (link !== session) return;
  session.known.delete(id);
  const peer = session.peers.get(id);
  if (peer) {
    session.peers.delete(id);
    match.replaceSlot(peer.slot, false);
    setNetworkStatus("ОНЛАЙН · " + (session.peers.size + 1) + " / 14");
  }
  if (session.peer === id) {
    if (match) session.progress = playerProgress(match.hero);
    session.peer = null;
    session.joined = performance.now();
    setNetworkStatus("Переподключение…");
  }
}

function maintainRoom(session) {
  if (link !== session) return;
  const now = performance.now();
  for (const id of Object.keys(session.room.getPeers())) announce(session, id);
  for (const [id, p] of session.known) if (now - p.seen > 6500) forgetPeer(session, id);
  const hosts = [...session.known]
    .filter(([, p]) => p.host)
    .sort((a, b) => a[1].token.localeCompare(b[1].token));
  if (session.peer) {
    if (!session.welcomed && now - session.requested > 2800) forgetPeer(session, session.peer);
    else if (!session.welcomed) requestSlot(session, session.peer);
    return;
  }
  const available = hosts.find(([, p]) => p.free);
  if (
    available &&
    (!session.host || available[1].token.localeCompare(session.token) < 0) &&
    (!session.host || !session.peers.size || available[1].token.localeCompare(session.token) < 0)
  ) {
    if (match) session.progress = playerProgress(match.hero);
    session.host = false;
    session.peers.clear();
    session.peer = available[0];
    session.requested = now;
    session.welcomed = false;
    session.version = -1;
    session.cards = [];
    session.lastFrame = -1;
    requestSlot(session, session.peer);
    return;
  }
  if (session.host || now - session.joined < searchTime) return;
  if (hosts.length && !available) {
    publicPlay(session.shard + 1);
    return;
  }
  const candidates = [session.token, ...[...session.known.values()].map((p) => p.token)].sort((a, b) =>
    a.localeCompare(b),
  );
  if (candidates[0] === session.token || now - session.joined > 5000) becomeHost(session);
}

function requestSlot(session, id) {
  transmit(session, id, { join: true, token: session.token, name: stats.name, progress: session.progress });
}

function becomeHost(session) {
  session.host = true;
  setNetworkStatus("ОНЛАЙН · " + (session.peers.size + 1) + " / 14");
  session.welcomed = false;
  const transfer = session.transfer;
  const own = transfer?.slots.find(([token]) => token === session.token);
  if (own) {
    try {
      match = restoreCheckpoint(transfer.world, own[1], gameSound);
      session.reserved = new Map(transfer.slots.filter(([token]) => token !== session.token));
      // Former hosts and stale seats become bots. Their actor progress can be restored by a returning peer.
      session.recovered = new Map([...session.reserved].map(([token, slot]) => [token, match.list[slot]]));
      for (const slot of session.reserved.values())
        match.replaceSlot(slot, false, slot === 0 ? "Raven" : undefined);
    } catch {
      match = null;
    }
  } else if (!match?.network || match.hero.slot !== 0 || session.hadRemoteFrame) {
    match = null;
  }
  if (!match) {
    match = new Match(stats.name || "Лучник", gameSound);
    match.network = true;
    restorePlayer(match.hero, session.progress);
    match.offer();
  }
  if (state === "room") showMatch();
}

function receiveNetwork(session, id, data) {
  if (session !== link || !data || typeof data !== "object") return;
  if (data.presence && typeof data.presence.token === "string" && data.presence.token.length <= 48) {
    session.known.set(id, { ...data.presence, seen: performance.now() });
  }
  if (session.host) {
    if (data.join === true && typeof data.token === "string" && data.token === session.known.get(id)?.token) {
      let peer = session.peers.get(id);
      if (!peer) {
        const reserved = session.reserved?.get(data.token);
        const first = match.list.findIndex((a) => a.id && !a.dragon);
        const slot = reserved !== undefined && match.list[reserved]?.id ? reserved : first;
        if (slot < 0) {
          transmit(session, id, { full: true });
          return;
        }
        const name = typeof data.name === "string" ? data.name.slice(0, 14) : "";
        const actor = match.replaceSlot(slot, true, name || "Лучник");
        const recovered = session.recovered?.get(data.token);
        if (recovered) {
          Object.assign(actor, recovered, { slot, name: actor.name, input: idleInput() });
          session.recovered.delete(data.token);
        } else restorePlayer(actor, data.progress);
        match.offer(actor);
        peer = { slot, token: data.token, inputTime: 0, sounds: [] };
        session.peers.set(id, peer);
        setNetworkStatus("ОНЛАЙН · " + (session.peers.size + 1) + " / 14");
      }
      transmit(session, id, { welcome: peer.slot });
    }
    const p = session.peers.get(id);
    if (!p) return;
    const a = match.list[p.slot];
    if (data.input) {
      const { x, y, aim, fire, dash } = data.input;
      if ([x, y, aim].every(Number.isFinite)) {
        const norm = Math.max(1, Math.hypot(x, y));
        a.input = { x: x / norm, y: y / norm, aim, fire: !!fire, dash: a.input.dash || !!dash };
        p.inputTime = performance.now();
      }
    }
    if (
      a.hp > 0 &&
      data.version === a.version &&
      Number.isInteger(data.revise) &&
      data.revise >= -1 &&
      data.revise < 3
    )
      match.revise(a, data.revise);
    if (
      a.hp > 0 &&
      Number.isInteger(data.pick) &&
      data.pick >= 0 &&
      data.pick < 3 &&
      data.version === a.version
    )
      match.choose(data.pick, a);
    return;
  }
  if (id !== session.peer) return;
  if (data.full) {
    publicPlay(session.shard + 1);
    return;
  }
  if (Number.isInteger(data.welcome) && data.welcome >= 0 && data.welcome < CAPACITY) {
    session.slot = data.welcome;
    setNetworkStatus("ОНЛАЙН · подключено");
    session.welcomed = true;
  }
  if (!session.welcomed) return;
  if (data.transfer && Array.isArray(data.transfer.slots)) session.transfer = data.transfer;
  if (data.frame) {
    try {
      if (!match) {
        match = new Match(stats.name || "Лучник", gameSound);
        match.network = true;
      }
      readFrame(data.frame);
      session.hadRemoteFrame = true;
      if (state === "room") showMatch();
    } catch {
      forgetPeer(session, id);
    }
  }
}
// Compact actor rows exclude enemy references and other simulation-only fields.
const fields =
  "x y slot id name color hp max level kills walk aim recoil flash slow immune trail dashWait recharge pets size shield fire frost poison respawn dragon elite giant blood shadowPos deaths dragons wardTime huntTimer".split(
    " ",
  );
const roundCoord = (v) => Math.round(v * 10) / 10;
function snapshot(m, peer) {
  const guest = m.list[peer.slot];
  const frame = {
    t: m.time,
    c: guest.combo,
    b: guest.bestCombo,
    ct: guest.comboTime,
    k: guest.shake,
    p: guest.pulse,
    actors: m.list.map((a) =>
      fields.map((k) => (typeof a[k] === "number" ? roundCoord(a[k]) : (a[k] ?? null))),
    ),
    xp: guest.xp,
    next: guest.next,
    skills: upgrades.map((u) => guest.skills[u[0]] || 0),
    pending: guest.pending,

    version: guest.version,
    bans: guest.bans,
    reroll: guest.reroll,
    exile: guest.exile,
    zones: m.zones.map(({ x, y, r, type }) => ({ x, y, r, type })),
    cards: guest.choices.map((u) => upgrades.indexOf(u)),
    shots: m.shots
      .filter((s) => !s.hidden && Math.abs(s.x - guest.x) < 1300 && Math.abs(s.y - guest.y) < 950)
      .map((s) => [
        s.owner.slot,
        roundCoord(s.x),
        roundCoord(s.y),
        Math.round(s.dx),
        Math.round(s.dy),
        +s.secondary,
        +!!s.heated,
        s.spin ? [s.spin.dir, s.spin.radius, s.spin.rotation, s.spin.lap] : null,
      ]),
    fx: m.fx.filter((f) => f.text || f.r || f.to || f.spark).slice(-55),
    sounds: peer.sounds.splice(0),
    hazards: m.hazards.map((z) => [z.x, z.y, z.r, z.t, z.duration]),
    finisher: guest.finisher || "",
    over: m.over,
  };
  if (!peer.lastDrops || m.time - peer.lastDrops > 0.16 || m.over) {
    peer.lastDrops = m.time;
    frame.drops = m.drops.map((d) => [Math.round(d.x), Math.round(d.y), +(d.type === "heart")]);
  }
  return frame;
}
function hostFrame(now) {
  if (now - link.sent < 47) return;
  link.sent = now;
  if (now - link.checkpointAt >= 1800) {
    link.checkpointAt = now;
    if (link.peers.size) {
      const transfer = {
        world: checkpoint(match),
        slots: [
          [link.token, match.hero.slot],
          ...[...link.peers.values()].map((peer) => [peer.token, peer.slot]),
        ],
      };
      for (const id of link.peers.keys()) transmit(link, id, { transfer });
    }
  }
  for (const [id, peer] of link.peers) {
    const player = match.list[peer.slot];
    if (now - peer.inputTime > 280) player.input = idleInput();
    if (peer.sending) continue;
    peer.sending = true;
    transmit(link, id, { frame: snapshot(match, peer) }).finally(() => {
      peer.sending = false;
    });
  }
}
function readFrame(f) {
  const m = match;
  if (!m || !Array.isArray(f.actors) || f.actors.length !== CAPACITY + nests.length) return;
  const prev = link.lastFrame < 0 ? f.t : link.lastFrame;
  if (f.t < prev) return;
  link.lastFrame = f.t;
  const list = f.actors.map((row) => Object.fromEntries(fields.map((key, i) => [key, row[i]])));
  for (const a of list) {
    a.name = String(a.name).slice(0, 14);
    if (!/^#[a-f0-9]{6}$/i.test(a.color)) a.color = "#359ada";
  }
  // Smooth the 20 Hz snapshots, but never tween across a respawn.
  const now = performance.now();
  link.blendMs = clamp((f.t - prev) * 1000, 18, 80);
  link.received = now;
  for (let i = 0; i < list.length; i++) {
    const a = list[i],
      old = m.list[i];
    if (old && old.hp > 0 && a.hp > 0 && dist(old, a) < 100) {
      a.fromX = old.x;
      a.fromY = old.y;
      a.toX = a.x;
      a.toY = a.y;
    }
  }
  m.list = list;
  m.hero = list[link.slot];
  setNetworkStatus("ОНЛАЙН · " + list.filter((a) => !a.id).length + " / 14");
  m.hazards = f.hazards.map(([x, y, r, t, duration]) => ({ x, y, r, t, duration }));
  m.hero.finisher = String(f.finisher).slice(0, 14);
  const a = m.hero;
  a.xp = Number(f.xp);
  a.next = Number(f.next);
  a.skills = {};
  upgrades.forEach((u, i) => {
    if (Number.isSafeInteger(f.skills[i]) && f.skills[i] > 0) a.skills[u[0]] = f.skills[i];
  });
  m.pending = Number(f.pending);

  Object.assign(a, { bans: f.bans, reroll: f.reroll, exile: f.exile, version: f.version });
  m.zones = f.zones;
  a.choices = link.cards || [];
  if (f.version !== link.version) {
    link.version = f.version;
    link.cards = m.choices = f.cards
      .slice(0, 3)
      .map((i) => upgrades[i])
      .filter(Array.isArray);
  }
  Object.assign(m, {
    time: f.t,
    combo: f.c,
    bestCombo: f.b,
    comboTime: f.ct,
    shake: f.k,
    pulse: f.p,
    fx: f.fx,
    over: !!f.over,
  });
  if (f.drops) m.drops = f.drops.map(([x, y, type], i) => ({ x, y, type: type ? "heart" : "gem", phase: i }));
  m.shots = f.shots.map(([id, x, y, dx, dy, secondary, heated, spin]) => ({
    owner: list[id],
    x,
    y,
    dx,
    dy,
    secondary,
    heated,
    spin: spin && { dir: spin[0], radius: spin[1], rotation: spin[2], lap: spin[3] },
  }));
  for (const [key, n] of f.sounds) if (Object.hasOwn(volumes, key)) sound(key, Number(n) || 0);
}
function guestFrame(now) {
  if (now - link.sent >= 24 || dashing || singleShot) {
    link.sent = now;
    sendNet({ input: state === "play" ? controls() : idleInput() });
    dashing = singleShot = false;
  }
  const t = clamp((now - link.received) / link.blendMs, 0, 1);
  for (const a of match.list) {
    if (a.fromX === undefined) continue;
    a.x = a.fromX + (a.toX - a.fromX) * t;
    a.y = a.fromY + (a.toY - a.fromY) * t;
  }
  const a = match.hero;
  $("#dash").style.setProperty("--cool", Math.max(0, (100 * a.dashWait) / a.recharge) + "%");
  if (state === "play") {
    draw(match, sticks);
    syncTray();
  }
}
