"use strict";

let link = null;
let networkLibrary;
let leavingRoom = Promise.resolve();
const searchTime = 1500;

function stopLink() {
  const session = link;
  link = null;
  const badge = document.querySelector("#networkBadge");
  if (badge) delete badge.dataset.quality;
  if (!session) return;
  const closing = [];
  if (session.host) {
    // A clean private exit can delegate the match exactly once. A timeout never grants authority.
    const successor = session.code && bestRoomHost(session, true);
    for (const id of session.peers.keys()) {
      const message = id === successor ? { handoff: worldTransfer(session) } : { depart: true };
      closing.push(transmit(session, id, message));
    }
  } else if (session.peer)
    closing.push(transmit(session, session.peer, { release: true, joinId: session.joinId }));
  clearInterval(session.timer);
  clearTimeout(session.retry);
  if (session.room) {
    const room = session.room;
    const finish = () => Promise.resolve(room.leave()).catch(() => {});
    // Finish the old registration before joining the same code again.
    leavingRoom = closing.length
      ? Promise.race([Promise.allSettled(closing), new Promise((resolve) => setTimeout(resolve, 900))]).then(
          finish,
        )
      : finish();
  }
}

function transmit(session, id, data) {
  return session.channel.send(data, { target: id }).catch(() => {});
}
function sendNet(data) {
  if (link?.peer && !link.host) return transmit(link, link.peer, { joinId: link.joinId, ...data });
}

function loadNetwork() {
  if (!networkLibrary)
    networkLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/trystero.min.js?v=2";
      script.onload = resolve;
      script.onerror = () => {
        networkLibrary = null;
        reject(Error("Trystero"));
      };
      document.head.append(script);
    });
  return networkLibrary;
}

async function publicPlay(shard = 0, code = "", creator = false) {
  stopLink();
  const session = (link = {
    shard,
    code,
    creator: !!code && creator,
    created: Date.now(),
    token: crypto.randomUUID?.() || Math.random().toString(36).slice(2),
    known: new Map(),
    cooldown: new Map(),
    peers: new Map(),
    joined: performance.now(),
    sent: 0,
    checkpointAt: 0,
    version: -1,
    host: false,
    progress: match?.network ? playerProgress(match.hero) : readProgress("online"),
  });
  if (code) showLobby(session);
  else setNetworkStatus("Поиск арены…");
  // A slow script or relay should never keep the launch dialog open.
  session.timer = setInterval(() => maintainRoom(session), 350);
  connectRoom(session);
}

async function connectRoom(session) {
  try {
    await Promise.all([loadNetwork(), leavingRoom]);
    if (link !== session) return;
    // Each join gets a new endpoint, even when re-entering the same room in one tab.
    const Trystero = createTrystero();
    session.room = Trystero.joinRoom(
      {
        appId: session.code ? "bowrush-friends-v6" : "bowrush-public-v5",
        ...(session.code ? { use: [Trystero.scale({ maxDirectPeers: CAPACITY })] } : {}),
        identity: "none",
        relayConfig: {
          urls: [
            "wss://nostr.hifish.org",
            "wss://relay.nostr.com",
            "wss://relay.notoshi.win",
            "wss://relay.primal.net",
          ],
        },
      },
      session.code ? "friends-" + session.code : "arena-" + session.shard,
    );
    const room = session.room;
    if (session.code) {
      room.onError(({ code }) => {
        if (link !== session || session.room !== room) return;
        if (code === "relay-failed") session.issue = "Сеть поиска недоступна";
        if (code === "peer-connect-failed")
          session.issue = "Нет прямой связи. Ищем путь через других игроков";
      });
      await room.ready;
      if (link !== session || session.room !== room) return;
    }
    session.channel = room.makeAction("bowrush");
    session.channel.onMessage((data, { peerId }) => receiveNetwork(session, peerId, data));
    session.room.onPeerJoin(({ peerId }) => {
      if (session === link) announce(session, peerId);
    });
    session.room.onPeerLeave(({ peerId }) => forgetPeer(session, peerId));
    if (session.code) {
      session.ready = true;
      privateLobby(session, performance.now());
    } else if (session.host) setNetworkStatus("Онлайн · поиск игроков");
  } catch {
    if (link !== session) return;
    session.room?.leave();
    session.room = null;
    if (session.code) {
      session.ready = false;
      setNetworkStatus("Нет связи с сетью. Повторяем подключение…");
    } else {
      if (!session.host) becomeHost(session);
      setNetworkStatus("Боты · повтор подключения");
    }
    session.retry = setTimeout(() => connectRoom(session), 4000);
  }
}

function setNetworkStatus(message) {
  if (!link?.code && matchMedia("(max-width: 650px)").matches && message.includes("поиск игроков"))
    message = "Поиск игроков";
  const element = document.querySelector("#networkStatus");
  if (element && element.textContent !== message) element.textContent = message;
  const badge = document.querySelector("#networkBadge");
  const text = link?.code ? "WIP · " + link.code + " · " + message : message;
  if (badge && badge.textContent !== text) badge.textContent = text;
}
function announce(session, id) {
  transmit(session, id, {
    presence: {
      token: session.token,
      ...(session.code
        ? {
            name: stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
            creator: session.creator,
            startFor: session.creator && !session.started ? session.startFor : undefined,
            direct: session.room.getTopology().directPeerIds,
          }
        : {}),
      host: session.host,
      hostSlot: session.host ? match.hero.slot : undefined,
      seats: session.peers.size,
      created: session.created,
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
    setNetworkStatus(
      session.peers.size || session.code
        ? "Онлайн · " + (session.peers.size + 1) + " / 14"
        : "Онлайн · поиск игроков",
    );
  }
  if (session.peer === id) {
    session.rtt = undefined;
    if (match && session.hadRemoteFrame) session.progress = playerProgress(match.hero);
    session.peer = null;
    session.welcomed = false;
    session.joined = performance.now() - (session.code ? 0 : searchTime);
    if (session.code) {
      session.hadRemoteFrame = false;
      session.transfer = null;
      session.version = -1;
      session.cards = null;
      match = null;
      if (state !== "room") showLobby(session);
    }
    setNetworkStatus("Переподключение…");
  }
}

// Keep the most populated arena. If both just started with bots, prefer the older one.
// Tokens break ties when room ages are identical.
function hostOrder(a, b) {
  if (a.created && b.created) {
    const difference = a.seats - b.seats || b.created - a.created;
    if (difference) return -difference;
  }
  return a.token.localeCompare(b.token);
}
function maintainRoom(session) {
  if (link !== session) return;
  const now = performance.now();
  updateLatency(session, now);
  if (state === "pause") refreshPlayers();
  if (!session.room || (session.code && !session.ready)) {
    if (session.code) return;
    if (!session.host && now - session.joined >= searchTime) becomeHost(session);
    return;
  }
  for (const [id, until] of session.cooldown) if (now >= until) session.cooldown.delete(id);
  for (const id of Object.keys(session.room.getPeers())) announce(session, id);
  for (const [id, p] of session.known) if (now - p.seen > 6500) forgetPeer(session, id);
  if (session.code) {
    privateLobby(session, now);
    return;
  }
  const hosts = [...session.known]
    .filter(([id, p]) => p.host && !session.cooldown.has(id))
    .sort((a, b) => hostOrder(a[1], b[1]));
  if (
    session.peer &&
    session.hadRemoteFrame &&
    now - session.received > 1500 &&
    now - (session.known.get(session.peer)?.seen ?? 0) > 1400
  ) {
    // A vanished host is different from a slow simulation with live heartbeats.
    const id = session.peer;
    session.cooldown.set(id, now + 6500);
    forgetPeer(session, id);
    return;
  }
  if (session.peer) {
    if (
      session.known.get(session.peer)?.host === false ||
      now - (session.received ?? session.requested) > 4500
    ) {
      const id = session.peer;
      session.cooldown.set(id, now + 8000);
      transmit(session, id, { release: true });
      forgetPeer(session, id);
      becomeHost(session);
    } else if (!session.welcomed) requestSlot(session, session.peer);
    return;
  }
  const available = hosts.find(([, p]) => p.free);
  if (
    available &&
    (!session.host ||
      hostOrder(available[1], { created: session.created, seats: session.peers.size, token: session.token }) <
        0)
  ) {
    joinHost(session, available[0], now);
    return;
  }
  if (session.host || now - session.joined < searchTime) return;
  if (hosts.length && !available) {
    publicPlay(session.shard + 1);
    return;
  }
  const candidates = [
    session.token,
    ...[...session.known].filter(([id]) => !session.cooldown.has(id)).map(([, p]) => p.token),
  ].sort((a, b) => a.localeCompare(b));
  if (candidates[0] === session.token || now - session.joined > 5000) becomeHost(session);
}

function joinHost(session, id, now) {
  if (match && (session.host || session.hadRemoteFrame)) session.progress = playerProgress(match.hero);
  session.fromGuest = !!session.hadRemoteFrame;
  session.host = false;
  for (const peer of session.peers.values()) match.replaceSlot(peer.slot, false);
  session.peers.clear();
  session.peer = id;
  session.requested = now;
  session.received = null;
  session.transfer = null;
  session.hadRemoteFrame = false;
  setNetworkStatus("Вход на арену…");
  session.welcomed = false;
  session.version = -1;
  session.cards = [];
  resetStream(session);
  session.joinId = (session.joinId || 0) + 1;
  requestSlot(session, session.peer);
}

// Only the creator assigns the initial simulation. Prefer a direct path to everyone.
// Trystero can route remaining pairs through a mutual peer in a partial mesh.
function bestRoomHost(s, leaving = false) {
  const graph = s.room.getTopology();
  const members = [...s.known.keys()].filter((id) => !leaving || s.peers.has(id));
  if (!leaving) members.unshift(graph.peerId);
  let best = null,
    score = -1;
  for (const id of members) {
    const direct = id === graph.peerId ? graph.directPeerIds : s.known.get(id).direct;
    const n = members.filter((key) => direct?.includes(key)).length;
    if (n > score) {
      best = id;
      score = n;
    }
  }
  return best;
}
function startPrivateMatch(s) {
  if (link !== s || !s.creator || !s.ready || s.startFor || s.started || s.known.size >= CAPACITY) return;
  const id = bestRoomHost(s);
  s.startFor = s.known.get(id)?.token || s.token;
  privateLobby(s, performance.now());
}
function privateLobby(s, now) {
  if (state === "room") refreshLobby(s);
  if (s.host) return;
  if (s.peer) {
    if (now - (s.received ?? s.requested) > 5000 || s.known.get(s.peer)?.host === false) {
      const id = s.peer;
      transmit(s, id, { release: true, joinId: s.joinId });
      s.cooldown.set(id, now + 1800);
      forgetPeer(s, id);
    } else if (!s.welcomed) requestSlot(s, s.peer);
    return;
  }
  const hosts = [...s.known].filter(([, p]) => p.host);
  const owners = [...s.known.values()].filter((p) => p.creator);
  const owner = owners[0];
  if (hosts.length > 1 || owners.length + Number(s.creator) > 1) {
    setNetworkStatus("Конфликт комнат. Попросите новую ссылку.");
    return;
  }
  if (hosts.length) {
    const [id, host] = hosts[0];
    s.started = true;
    if (!host.free) return setNetworkStatus("Все места заняты. Ждём свободное место…");
    if (!s.cooldown.has(id)) joinHost(s, id, now);
    return;
  }
  if (!s.started && (s.creator ? s.startFor : owner?.startFor) === s.token) {
    s.started = true;
    becomeHost(s, true);
    return;
  }
  const waiting = now - s.joined > 8000;
  let message;
  if (s.failedTransfer) message = "Не удалось перенести бой. Создайте новую комнату.";
  else if (s.started)
    message = waiting
      ? "Нет связи с хостом. Если он закрыл вкладку, создайте новую комнату."
      : "Связь с хостом потеряна. Ищем хоста…";
  else if (s.startFor || owner?.startFor) message = "Ждём запуска общей арены…";
  else if (s.issue && !s.known.size) message = s.issue + ". Повторяем подключение…";
  else if (s.creator)
    message =
      s.known.size >= CAPACITY
        ? "Слишком много участников. Максимум 14."
        : s.known.size
          ? "Участники в лобби. Можно начинать."
          : "Пригласите друзей по ссылке или коду.";
  else if (owner) message = "Ждём, пока создатель начнёт бой.";
  else
    message = waiting
      ? "Нет связи с создателем. Проверьте код. Поиск продолжается…"
      : "Ищем создателя комнаты…";
  setNetworkStatus(message);
}

function requestSlot(session, id) {
  transmit(session, id, {
    join: true,
    gzip: typeof DecompressionStream !== "undefined",
    joinId: session.joinId,
    token: session.token,
    name: stats.name,
    look: validLook(stats.look),
    progress: session.progress,
  });
}

function becomeHost(session, assigned = false) {
  // Public election and timeout paths have no authority over a private match.
  if (session.code && !assigned) return;
  session.host = true;
  session.sent = 0;
  session.checkpointAt = 0;
  setNetworkStatus(
    session.peers.size || session.code
      ? "Онлайн · " + (session.peers.size + 1) + " / 14"
      : "Онлайн · поиск игроков",
  );
  session.welcomed = false;
  const transfer = session.transfer;
  session.transfer = null;
  session.recovered = null;
  session.hunts = [];
  session.reserved = null;
  const own = transfer?.slots.find(([token]) => token === session.token);
  if (own) {
    try {
      match = restoreCheckpoint(transfer.world, own[1], gameSound);
      // Temporarily vacated seats are bots. Rebind revenge by peer identity, never by seat alone.
      const tokens = new Map(transfer.slots.map(([token, slot]) => [slot, token]));
      for (const [token, slot] of transfer.slots) {
        const actor = match.list[slot];
        if (tokens.has(actor.revenge)) {
          session.hunts.push({ token, target: tokens.get(actor.revenge), deaths: actor.deaths });
          actor.revenge = null;
        }
      }
      session.reserved = new Map(transfer.slots.filter(([token]) => token !== session.token));
      // Former hosts and stale seats become bots. Their actor progress can be restored by a returning peer.
      session.recovered = new Map([...session.reserved].map(([token, slot]) => [token, match.list[slot]]));
      for (const slot of session.reserved.values())
        match.replaceSlot(slot, false, slot === 0 ? "Raven" : undefined);
    } catch {
      session.hunts = [];
      session.recovered = session.reserved = null;
      match = null;
      if (session.code) {
        session.host = false;
        session.failedTransfer = true;
        showLobby(session);
        return;
      }
    }
  } else if (!match?.network || match.hero.slot !== 0 || session.hadRemoteFrame || session.fromGuest) {
    match = null;
  }
  if (!match) {
    match = new Match(
      stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
      gameSound,
    );
    match.network = true;
    restorePlayer(match.hero, session.progress);
    match.offer();
  }
  match.hero.look = validLook(stats.look);
  if (state === "room") showMatch();
}

function receiveNetwork(session, id, data) {
  if (session !== link || !data || typeof data !== "object") return;
  if (Number.isFinite(data.ping)) transmit(session, id, { pong: data.ping });
  if (Number.isFinite(data.pong)) {
    const info = session.host ? session.peers.get(id) : id === session.peer ? session : null;
    if (info && info.pingAt === data.pong) {
      const ms = performance.now() - data.pong;
      info.rtt = info.rtt === undefined ? ms : info.rtt * 0.68 + ms * 0.32;
      info.pongAt = performance.now();
    }
  }
  if (data.presence && typeof data.presence.token === "string" && data.presence.token.length <= 48) {
    const p = data.presence;
    session.known.set(id, {
      token: p.token,
      created: p.created,
      seats: p.seats,
      free: p.free,
      host: p.host,
      hostSlot: p.hostSlot,
      name: p.name,
      creator: p.creator,
      startFor: p.startFor,
      direct: Array.isArray(p.direct) ? p.direct.slice(0, CAPACITY) : [],
      seen: performance.now(),
    });
  }
  if (session.host) {
    if (
      data.join === true &&
      Number.isSafeInteger(data.joinId) &&
      typeof data.token === "string" &&
      data.token === session.known.get(id)?.token
    ) {
      let peer = session.peers.get(id);
      if (!peer) {
        const duplicate = [...session.peers].find(([key, p]) => key !== id && p.token === data.token);
        if (duplicate) {
          peer = duplicate[1];
          session.peers.delete(duplicate[0]);
          session.peers.set(id, peer);
          peer.full = true;
        }
      }
      if (!peer) {
        const reserved = session.reserved?.get(data.token);
        const first = match.list.findIndex((a) => a.id && !a.dragon);
        const slot = reserved !== undefined && match.list[reserved]?.id ? reserved : first;
        if (slot < 0) {
          transmit(session, id, { full: true });
          return;
        }
        const name = typeof data.name === "string" ? data.name.slice(0, 14) : "";
        const actor = match.replaceSlot(
          slot,
          true,
          name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
        );
        const recovered = session.recovered?.get(data.token);
        if (recovered) {
          Object.assign(actor, recovered, { slot, name: actor.name, input: idleInput(), damageLog: [] });
          session.recovered.delete(data.token);
        } else restorePlayer(actor, data.progress);
        actor.look = validLook(data.look);
        match.offer(actor);
        peer = { slot, token: data.token, sounds: [] };
        session.peers.set(id, peer);
        if (session.hunts?.length) {
          const seats = new Map([...session.peers.values()].map((p) => [p.token, p.slot]));
          seats.set(session.token, match.hero.slot);
          session.hunts = session.hunts.filter(({ token, target, deaths }) => {
            const hunter = match.list[seats.get(token)];
            if (hunter && hunter.deaths !== deaths) return false;
            if (!hunter || !seats.has(target)) return true;
            hunter.revenge = seats.get(target);
            return false;
          });
        }
        setNetworkStatus(
          session.peers.size || session.code
            ? "Онлайн · " + (session.peers.size + 1) + " / 14"
            : "Онлайн · поиск игроков",
        );
      }
      if (peer.joinId > data.joinId) return;
      if (peer.joinId !== data.joinId) {
        Object.assign(peer, {
          joinId: data.joinId,
          gzip: data.gzip === true,
          seq: 0,
          ack: 0,
          queued: 0,
          inputs: [],
          full: true,
          lastAck: 0,
        });
      }
      transmit(session, id, { welcome: peer.slot, joinId: peer.joinId });
    }
    const p = session.peers.get(id);
    if (!p || (data.joinId !== undefined && data.joinId !== p.joinId)) return;
    const a = match.list[p.slot];
    if (data.release) {
      forgetPeer(session, id);
      return;
    }
    if (data.resync) p.full = true;
    if (Array.isArray(data.inputs) && data.joinId === p.joinId) {
      enqueueInputs(p, data);
    }
    if (data.version === a.version && data.revise === -1) match.revise(a, -1);

    if (
      a.hp > 0 &&
      Number.isInteger(data.pick) &&
      data.pick >= 0 &&
      data.pick < 3 &&
      data.version === a.version
    )
      match.choose(data.pick, a, data.removalId);
    return;
  }
  if (id !== session.peer) return;
  if (data.joinId !== undefined && data.joinId !== session.joinId) return;
  if (session.code && data.handoff && session.hadRemoteFrame) {
    const transfer = data.handoff;
    if (!Array.isArray(transfer.slots) || !transfer.slots.every(Array.isArray)) return;
    const own = transfer.slots.find(([token]) => token === session.token);
    if (!own || own[1] !== session.slot || !transfer.world?.actors?.[own[1]]) return;
    session.progress = playerProgress(match.hero);
    session.transfer = transfer;
    session.peer = null;
    session.hadRemoteFrame = false;
    session.known.delete(id);
    becomeHost(session, true);
    return;
  }
  if (data.depart) {
    session.cooldown.set(id, performance.now() + 6500);
    forgetPeer(session, id);
    return;
  }
  if (data.full) {
    if (session.code) {
      session.cooldown.set(id, performance.now() + 2000);
      forgetPeer(session, id);
      setNetworkStatus("Комната заполнена. Ждём свободное место…");
    } else publicPlay(session.shard + 1);
    return;
  }
  if (Number.isInteger(data.welcome) && data.welcome >= 0 && data.welcome < CAPACITY) {
    session.slot = data.welcome;
    setNetworkStatus("Синхронизация…");
    session.welcomed = true;
  }
  if (!session.welcomed) return;
  if (!(data instanceof Uint8Array || data.frame || data.transfer)) return;
  // Decompression may finish out of order. Always apply patches in delivery order.
  const join = session.joinId;
  session.reading = (session.reading || Promise.resolve())
    .then(async () => {
      if (data instanceof Uint8Array) data = await unpack(data);
      if (link !== session || session.peer !== id || session.joinId !== join || session.host) return;
      if (data.transfer && Array.isArray(data.transfer.slots)) session.transfer = data.transfer;
      if (!data.frame || data.joinId !== join) return;
      if (!match)
        match = new Match(
          stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
          gameSound,
        );
      if (!readFrame(data.frame)) return;
      session.hadRemoteFrame = true;
      if (state === "room") showMatch();
    })
    .catch(() => {
      if (link === session && session.peer === id) requestResync(session);
    });
}

// Only the host runs combat. Both sides advance movement in the same fixed steps.
const STEP = 1 / 90;
function stepsFor(clock, elapsed) {
  clock.carry = (clock.carry || 0) + clamp(elapsed, 0, 1);
  const count = Math.floor((clock.carry + 1e-9) / STEP);
  clock.carry -= count * STEP;
  return count;
}
function resetStream(s) {
  Object.assign(s, {
    history: [],
    samples: [],
    lastFrame: -1,
    seq: 0,
    sentInput: 0,
    inputSeq: 0,
    sent: 0,
    carry: 0,
    rows: null,
    shotRows: null,
    renderTime: null,
    predicted: null,
    offsetX: 0,
    offsetY: 0,
    rtt: undefined,
    measureSince: undefined,
    pingAt: undefined,
    pongAt: undefined,
    resyncAt: undefined,
    jitter: 0,
  });
}
function updateLatency(s, now) {
  const targets = s.host ? [...s.peers] : s.peer && s.hadRemoteFrame ? [[s.peer, s]] : [];
  let worst = 0,
    stale = false;
  for (const [id, p] of targets) {
    if (now - (p.pingAt ?? -Infinity) >= 1400) {
      p.measureSince ??= now;
      p.pingAt = now;
      transmit(s, id, { ping: now });
    }
    if (p.rtt != null) worst = Math.max(worst, Math.round(p.rtt), 1);
    if (now - (p.pongAt ?? p.measureSince) > 3200) stale = true;
  }
  const badge = document.querySelector("#networkBadge");
  if (!badge) return;
  if (!targets.length) {
    delete badge.dataset.quality;
    return;
  }
  if (!s.host && now - s.received > 550) stale = true;
  const quality = stale
    ? "Сбой связи"
    : !worst
      ? "Замер…"
      : worst > 180 || s.jitter > 65
        ? "Слабая"
        : worst > 90 || s.jitter > 30
          ? "Средняя"
          : "Хорошая";
  const label = worst ? quality + " · " + worst + " мс" : quality;
  if (badge.dataset.quality !== label) badge.dataset.quality = label;
}

// Never run extra physics on request from a client. Inputs are consumed once per tick.
function enqueueInputs(p, data) {
  if (Array.isArray(data.view) && data.view.length === 2 && data.view.every(Number.isFinite))
    p.view = data.view;
  if (Number.isSafeInteger(data.seen) && data.seen <= p.seq) p.lastAck = Math.max(p.lastAck, data.seen);
  for (const row of data.inputs.slice(-24)) {
    if (!Array.isArray(row)) continue;
    const [seq, x, y, aim, flags] = row;
    if (!Number.isSafeInteger(seq) || seq <= p.queued || ![x, y, aim].every(Number.isFinite)) continue;
    const n = Math.max(1, Math.hypot(x, y));
    p.inputs.push({ seq, x: x / n, y: y / n, aim, fire: !!(flags & 1), dash: !!(flags & 2) });
    p.queued = seq;
  }
  if (p.inputs.length > 18) p.inputs.splice(0, p.inputs.length - 9);
}
function remoteInputs(m, session) {
  for (const p of session.peers.values()) {
    const a = m.list[p.slot];
    // Absorb one batch of jitter instead of stopping the archer at every packet boundary.
    if (!p.playing && p.inputs.length >= 4) p.playing = true;
    const next = p.playing ? p.inputs.shift() : null;
    if (next) {
      p.ack = next.seq;
      a.input = next;
    } else {
      p.playing = false;
      a.input = { ...idleInput(), aim: a.aim };
    }
  }
}

const fields =
  "x y slot id name color hp max level kills walk aim recoil flash slow immune trail dashWait recharge pets size shield fire frost poison respawn dragon elite giant blood shadowPos deaths dragons wardTime huntTimer dash grade lifeKills lifeXP hoard revenge multi multiAt look haul haulUntil sprintUntil reserve stolen".split(
    " ",
  );
const roundCoord = (v) => Math.round(v * 10) / 10;
const precise = new Set(["aim", "recoil", "flash", "dash", "dashWait"]);
function actorRows(m) {
  return m.list.map((a) =>
    fields.map((k) =>
      typeof a[k] === "number"
        ? precise.has(k)
          ? Math.round(a[k] * 1000) / 1000
          : roundCoord(a[k])
        : (a[k] ?? null),
    ),
  );
}
// Immutable baseline per peer. A patch references exactly one predecessor.
function actorDelta(rows, base) {
  const patches = [];
  rows.forEach((row, i) => {
    const patch = [i];
    row.forEach((value, k) => {
      if (value !== base[i][k] || (value && typeof value === "object")) patch.push(k, value);
    });
    if (patch.length > 1) patches.push(patch);
  });
  return patches;
}
function mergeRows(base, patches) {
  const rows = base.slice();
  for (const [slot, ...pairs] of patches) {
    const row = rows[slot].slice();
    for (let i = 0; i < pairs.length; i += 2) row[pairs[i]] = pairs[i + 1];
    rows[slot] = row;
  }
  return rows;
}
const shotIds = new WeakMap();
let shotSerial = 0;
function shotRows(m) {
  return m.shots
    .filter((s) => !s.hidden)
    .map((s) => {
      if (!shotIds.has(s)) shotIds.set(s, ++shotSerial);
      const row = [
        shotIds.get(s),
        roundCoord(s.x),
        roundCoord(s.y),
        Math.round(Math.atan2(s.dy, s.dx) * 1000),
        s.owner.slot,
        +!!s.secondary + 2 * +!!s.heated,
      ];
      if (s.spin)
        row.push(Math.round(s.spin.dir * 1000), roundCoord(s.spin.radius), s.spin.rotation, s.spin.lap);
      return row;
    });
}
function snapshot(m, p, rows = actorRows(m), shots = shotRows(m)) {
  const a = m.list[p.slot];
  const full = !p.rows || p.full || m.time - p.fullAt >= 2;
  const f = {
    seq: (p.seq || 0) + 1,
    base: full ? 0 : p.seq,
    t: m.time,
    ack: p.ack || 0,
    slot: p.slot,
    c: a.combo,
    b: a.bestCombo,
    ct: a.comboTime,
    k: a.shake,
    p: a.pulse,
    rush: m.rushEnd,
    xp: a.xp,
    next: a.next,
    pending: a.pending,
    version: a.version,
    chargedAt: a.chargedAt,
    reroll: a.reroll,
    finisher: a.finisher || "",
    motion: [a.speed, !!a.colossus, a.shoveX, a.shoveY, a.landing || null, a.delay, a.rate],
    actors: full ? rows : actorDelta(rows, p.rows),
    shots: [],
    sounds: p.sounds.splice(0),
  };
  if (full || a.deaths !== p.deaths || m.time - p.reportAt >= 0.5) {
    f.report = { grave: a.grave || null, run: a.run, lastRun: a.lastRun || null };
    p.reportAt = m.time;
    p.deaths = a.deaths;
  }
  if (full || p.version !== a.version) {
    f.skills = upgrades.flatMap((u, i) => (a.skills[u[0]] ? [i, a.skills[u[0]]] : []));
    f.cards = a.choices.map(cardId);
  }
  const nextShots = new Map();
  // Mirror the camera at the map edges, including ultrawide and portrait displays.
  const [width, height] = p.view || [W + 240, H + 240];
  const left = clamp(a.x - width / 2, -125, Math.max(-125, W - width + 125));
  const top = clamp(a.y - height / 2, -120, Math.max(-120, H - height + 125));
  const inRange = (x, y) =>
    x >= left - 350 && x <= left + width + 350 && y >= top - 350 && y <= top + height + 350;
  for (const row of shots) {
    const [id, x, y] = row;
    if (!inRange(x, y)) continue;
    nextShots.set(id, row);
    const prev = !full && p.shots.get(id);
    f.shots.push(
      prev &&
        row.length === 6 &&
        prev.length === 6 &&
        row[3] === prev[3] &&
        row[4] === prev[4] &&
        row[5] === prev[5]
        ? [id, x, y]
        : row,
    );
  }
  p.shots = nextShots;
  // Particle clouds are spawned locally from one hit event.
  p.effects ??= new WeakSet();
  f.fx = [];
  for (const fx of m.fx) {
    if (fx.viewer != null && fx.viewer !== a.slot) continue;
    if (!(fx.text || fx.r || fx.to || fx.burstCount) || p.effects.has(fx)) continue;
    p.effects.add(fx);
    if (inRange(fx.x, fx.y)) f.fx.push(fx);
  }
  f.fx = f.fx.slice(-48);
  if (full || m.time - p.lastDrops > 0.15) {
    p.lastDrops = m.time;
    const drops = m.drops.map((d) => {
      const row = [Math.round(d.x), Math.round(d.y), d.type === "heart" ? 0 : d.value || 1];
      if (d.site || d.flight) row.push(+!!d.site);
      if (d.flight) row.push(Math.round(d.dx), Math.round(d.dy), Math.round(d.flight * 1000));
      return row;
    });
    const key = JSON.stringify(drops);
    if (full || key !== p.dropsKey) f.drops = drops;
    p.dropsKey = key;
  }
  if (full || m.zones.length || p.zones) f.zones = m.zones.map(({ x, y, r, type }) => ({ x, y, r, type }));
  p.zones = m.zones.length;
  if (full || m.hazards.length || p.hazards)
    f.hazards = m.hazards.map((z) => [z.x, z.y, z.r, z.t, z.duration]);
  p.hazards = m.hazards.length;
  p.seq = f.seq;
  p.rows = rows;
  p.version = a.version;
  p.full = false;
  if (full) p.fullAt = m.time;
  return f;
}

async function pack(packet) {
  if (typeof CompressionStream === "undefined") return packet;
  try {
    const stream = new Blob([JSON.stringify(packet)]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return packet;
  }
}
async function unpack(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4 * 1024 * 1024) {
      await reader.cancel();
      throw Error("Oversized world update");
    }
    chunks.push(value);
  }
  return JSON.parse(await new Blob(chunks).text());
}
// Migration uses a separate checkpoint. Never block gameplay while encoding it.
async function sendTransfer(session, transfer) {
  session.packing = true;
  try {
    const packet = { transfer };
    const packed = await pack(packet);
    if (session === link && session.host)
      await Promise.all([...session.peers].map(([id, p]) => transmit(session, id, p.gzip ? packed : packet)));
  } finally {
    session.packing = false;
  }
}
async function sendFrame(session, id, p, frame) {
  const packet = { frame, joinId: p.joinId };
  const data =
    p.gzip && (!frame.base || frame.shots.length > 40 || frame.fx.length > 8) ? await pack(packet) : packet;
  if (session === link && session.host && session.peers.get(id) === p) await transmit(session, id, data);
}
function hostFrame(now) {
  if (!link.peers.size || now - link.sent < 45) return;
  link.sent = now;
  const rows = actorRows(match),
    shots = shotRows(match);
  for (const [id, p] of link.peers) {
    // Throttle a congested connection without holding up other players.
    if (p.sending || (!p.full && p.seq - p.lastAck > 10 && now - p.lastSend < 300)) continue;
    p.lastSend = now;
    p.sending = true;
    const frame = snapshot(match, p, rows, shots);
    sendFrame(link, id, p, frame).finally(() => {
      p.sending = false;
    });
  }
  const revision = match.list
    .filter((a) => !a.id)
    .map((a) => [a.slot, a.version, a.deaths].join("/"))
    .join(",");
  if (
    !link.code &&
    !link.packing &&
    now - link.checkpointAt >= (revision !== link.savedRevision ? 350 : 1600)
  ) {
    link.savedRevision = revision;
    link.checkpointAt = now;
    sendTransfer(link, worldTransfer(link)).catch(() => {});
  }
}
function worldTransfer(s) {
  return {
    world: checkpoint(match),
    slots: [[s.token, match.hero.slot], ...[...s.peers.values()].map((peer) => [peer.token, peer.slot])],
  };
}
function requestResync(s) {
  const now = performance.now();
  if (now - (s.resyncAt ?? -Infinity) < 250) return;
  s.resyncAt = now;
  sendNet({ resync: true });
}

function predictStep(m, a, row) {
  if (a.hp <= 0) return;
  const [, x, y, aim, flags] = row;
  a.dashWait -= STEP;
  a.slow -= STEP;
  a.delay -= STEP;
  a.recoil = Math.max(0, a.recoil - STEP);
  if (flags & 1 && a.delay <= 0) {
    a.recoil = 0.115;
    a.delay = 1 / a.rate;
  }
  m.move(a, STEP, { x, y, aim, dash: !!(flags & 2) }, true);
}
function reconcile(m, s, a, ack) {
  const before = m.hero;
  const reset =
    !s.predicted || before.slot !== a.slot || before.deaths !== a.deaths || before.hp <= 0 || a.hp <= 0;
  s.history = s.history.filter((row) => row[0] > ack);
  if (reset) s.history = [];
  const predicted = { ...a };
  for (const row of s.history) predictStep(m, predicted, row);
  const smooth = !reset && dist(before, predicted) < 90;
  s.offsetX = smooth ? before.x - predicted.x : 0;
  s.offsetY = smooth ? before.y - predicted.y : 0;
  s.predicted = predicted;
  Object.assign(a, predicted, { x: predicted.x + s.offsetX, y: predicted.y + s.offsetY });
}
function readFrame(f) {
  const m = match,
    s = link;
  if (!m || !Number.isSafeInteger(f.seq) || f.seq <= s.seq || f.t < s.lastFrame) return false;
  if ((f.base && (f.base !== s.seq || !s.rows)) || f.slot !== s.slot) {
    requestResync(s);
    return false;
  }
  const rows = f.base ? mergeRows(s.rows, f.actors) : f.actors;
  if (
    rows.length !== CAPACITY + nests.length ||
    rows.some((row, i) => row[2] !== i || !Number.isFinite(row[0]) || !Number.isFinite(row[1])) ||
    rows[s.slot][3] !== 0
  ) {
    requestResync(s);
    return false;
  }
  const list = rows.map((row) => Object.fromEntries(fields.map((k, i) => [k, row[i]])));
  for (const a of list) {
    a.name = String(a.name).slice(0, 14);
    if (!/^#[a-f0-9]{6}$/i.test(a.color)) a.color = "#359ada";
    a.facing = m.list[a.slot]?.facing;
  }
  const shotMap = new Map();
  for (let row of f.shots) {
    if (row.length === 3) {
      const prev = s.shotRows?.get(row[0]);
      if (!prev) {
        requestResync(s);
        return false;
      }
      row = row.concat(prev.slice(3));
    }
    if (!list[row[4]]) {
      requestResync(s);
      return false;
    }
    shotMap.set(row[0], row);
  }
  const hero = list[s.slot];
  if (f.skills) {
    hero.skills = {};
    for (let i = 0; i < f.skills.length; i += 2) {
      const card = upgrades[f.skills[i]];
      if (card) hero.skills[card[0]] = f.skills[i + 1];
    }
    if (s.version !== f.version || !s.cards) s.cards = f.cards.map(cardById).filter(Array.isArray);
  } else hero.skills = m.hero.skills;
  Object.assign(hero, {
    grave: (f.report || m.hero).grave,
    run: (f.report || m.hero).run,
    lastRun: (f.report || m.hero).lastRun,
    xp: f.xp,
    next: f.next,
    pending: f.pending,
    version: f.version,
    chargedAt: f.chargedAt,
    reroll: f.reroll,
    choices: s.cards,
    finisher: String(f.finisher).slice(0, 14),
    combo: f.c,
    bestCombo: f.b,
    comboTime: f.ct,
    shake: f.k,
    pulse: f.p,
  });
  [hero.speed, hero.colossus, hero.shoveX, hero.shoveY, hero.landing, hero.delay, hero.rate] = f.motion;
  const now = performance.now();
  if (s.received != null)
    s.jitter = 0.85 * s.jitter + 0.15 * Math.abs(now - s.received - (f.t - s.lastFrame) * 1000);
  if (s.lastFrame < 0 || f.t - s.lastFrame > 0.35) {
    s.samples = [];
    s.renderTime = f.t - 0.07;
    m.fx = [];
    m.shots = [];
    s.predicted = null;
  }
  reconcile(m, s, hero, f.ack);
  // Keep the previous render sample associated with the current actors until interpolation runs.
  for (const shot of m.shots) shot.owner = list[shot.owner.slot];
  m.list = list;
  m.hero = hero;
  m.network = true;
  m.time = f.t;
  m.rushEnd = f.rush;
  m.over = false;
  s.samples.push({ t: f.t, actors: list.map((a) => ({ ...a })), shots: shotMap });
  if (s.samples.length > 12) s.samples.shift();
  Object.assign(s, {
    rows,
    shotRows: shotMap,
    received: now,
    lastFrame: f.t,
    seq: f.seq,
    version: f.version,
  });
  if (f.hazards) m.hazards = f.hazards.map(([x, y, r, t, duration]) => ({ x, y, r, t, duration }));
  if (f.zones) m.zones = f.zones;
  if (f.drops)
    m.drops = f.drops.map(([x, y, value, site, dx, dy, flight = 0], i) => ({
      x,
      y,
      value,
      site,
      dx,
      dy,
      flight: flight / 1000,
      type: value ? "gem" : "heart",
      phase: i,
    }));
  for (const fx of f.fx) {
    if (fx.burstCount) m.burst(fx, fx.color, clamp(fx.burstCount, 1, 24));
    else m.fx.push({ ...fx });
    if (fx.impact) m.sparks(fx, fx.impact.dir, fx.impact.big, fx.color);
  }
  for (const [key, n] of f.sounds) if (Object.hasOwn(volumes, key)) sound(key, Number(n) || 0);
  setNetworkStatus("Онлайн · " + list.filter((a) => !a.id).length + " / 14");
  return true;
}
const mix = (a, b, t) => a + (b - a) * t;
function interpolate(m, s, dt) {
  const samples = s.samples;
  if (!samples.length) return;
  const latest = samples.at(-1);
  const delay = clamp(0.068 + s.jitter / 650, 0.068, 0.155);
  const error = latest.t - delay - s.renderTime;
  s.renderTime = clamp(s.renderTime + dt * clamp(1 + error * 3, 0.86, 1.14), latest.t - 0.21, latest.t);
  while (samples.length > 2 && samples[1].t <= s.renderTime) samples.shift();
  const left = samples[0],
    right = samples[1] || left;
  const t = left === right ? 1 : clamp((s.renderTime - left.t) / (right.t - left.t), 0, 1);
  m.time = s.renderTime;
  for (const a of m.list) {
    if (a === m.hero) continue;
    const u = left.actors[a.slot],
      v = right.actors[a.slot];
    if (
      u.id !== a.id ||
      v.id !== a.id ||
      u.deaths !== a.deaths ||
      u.hp <= 0 ||
      v.hp <= 0 ||
      a.hp <= 0 ||
      dist(u, v) > 210
    )
      continue;
    a.x = mix(u.x, v.x, t);
    a.y = mix(u.y, v.y, t);
    a.aim = u.aim + angleDelta(u.aim, v.aim) * t;
    a.walk = mix(u.walk, v.walk, t);
    a.recoil = mix(u.recoil, v.recoil, t);
  }
  m.shots = [];
  for (const [id, v] of right.shots) {
    const u = left.shots.get(id) || v;
    const dir = u[3] / 1000 + angleDelta(u[3] / 1000, v[3] / 1000) * t;
    const spin = v.length > 6 ? { dir: v[6] / 1000, radius: v[7], rotation: v[8], lap: v[9] } : null;
    m.shots.push({
      owner: m.list[v[4]],
      x: mix(u[1], v[1], t),
      y: mix(u[2], v[2], t),
      dx: Math.cos(dir),
      dy: Math.sin(dir),
      secondary: v[5] & 1,
      heated: v[5] & 2,
      spin,
    });
  }
}
function guestFrame(now, dt) {
  const s = link;
  if (!s.hadRemoteFrame || !s.peer || !s.predicted) return;
  const input = state === "play" ? controls() : idleInput();
  const ticks = stepsFor(s, dt);
  const urgent = dashing || singleShot;
  for (let i = 0; i < ticks; i++) {
    const row = [++s.inputSeq, input.x, input.y, input.aim, +input.fire + 2 * +(input.dash && i === 0)];
    s.history.push(row);
    predictStep(match, s.predicted, row);
  }
  if (s.history.length > 90) s.history.splice(0, s.history.length - 90);
  if (ticks) {
    dashing = singleShot = false;
    if (now - s.sent >= 30 || urgent) {
      const inputs = s.history.filter((row) => row[0] > s.sentInput).slice(-24);
      sendNet({ inputs, seen: s.seq, view: [Math.ceil(vw / zoom), Math.ceil(vh / zoom)] });
      s.sentInput = s.inputSeq;
      s.sent = now;
    }
  }
  if (now - s.received > 450) requestResync(s);
  s.offsetX *= Math.exp(-dt * 20);
  s.offsetY *= Math.exp(-dt * 20);
  const a = match.hero;
  Object.assign(a, s.predicted, {
    aim: input.aim,
    x: s.predicted.x + s.offsetX,
    y: s.predicted.y + s.offsetY,
  });
  interpolate(match, s, dt);
  match.animateLoot(dt);
  match.animateEffects(dt);
  $("#dash").style.setProperty("--cool", Math.max(0, (100 * a.dashWait) / a.recharge) + "%");
  if (!document.hidden) draw(match, sticks);
  if (state === "play") syncTray();
}
