"use strict";

const $ = (s) => document.querySelector(s);
const menu = $("#menu"),
  panel = $("#panel"),
  shade = $("#shade"),
  content = $("#content");
let match = null,
  state = "menu",
  audioContext,
  choosingAt = 0;
const held = new Set(),
  sticks = { move: null, aim: null };
let pointer = null,
  shooting = false,
  singleShot = false,
  dashing = false;
let stats = { best: 0, games: 0, combo: 0, total: 0, sound: true, volume: 75, name: "" };
try {
  Object.assign(stats, JSON.parse(localStorage.getItem("bowrush-v1")));
} catch {}
function save() {
  try {
    localStorage.setItem("bowrush-v1", JSON.stringify(stats));
  } catch {}
  $("#best").textContent = stats.best;
}
// Import counters from runs saved before the menu tracked online and unfinished runs.
function recoverRecords() {
  const online = readProgress("online");
  let changed = online && updateRecords(stats, "online", online);
  const hero = readProgress("solo")?.actors?.[0];
  if (hero) {
    try {
      if (updateRecords(stats, "solo", JSON.parse(hero))) changed = true;
    } catch {}
  }
  if (changed) save();
}
recoverRecords();
$("#nickname").value = stats.name;
$("#best").textContent = stats.best;
for (const [x, y, w, h] of [
  [-3, 16, 19, 10],
  [13, 26, 3, 7],
  [86, 76, 19, 11],
  [68, -5, 5, 12],
  [-4, 83, 10, 7],
  [93, 24, 12, 7],
]) {
  const block = document.createElement("i");
  block.style.cssText = "left:" + x + "%;top:" + y + "%;width:" + w + "%;height:" + h + "%";
  $("#yard").append(block);
}
for (const [x, y] of [
  [8, 55],
  [17, 69],
  [21, 66],
  [27, 19],
  [79, 31],
  [86, 52],
  [72, 83],
  [13, 93],
]) {
  const gem = document.createElement("b");
  gem.style.cssText = "left:" + x + "%;top:" + y + "%";
  $("#yard").append(gem);
}

// Decode local PCM once. Short cooldowns prevent stacked effects from clipping.
const volumes = {
  hit: 0.59,
  crit: 0.62,
  kill: 0.39,
  multi: 0.32,
  arrow: 0.24,
  hurt: 0.36,
  tap: 0.18,
  level: 0.245,
  dash: 0.23,
  gem: 0.16,
  crystal: 0.115,
  heart: 0.155,
  loss: 0.38,
};
const buffers = {},
  played = {};
let mixer,
  master,
  lastHit = 0;
function sound(which, combo = 0) {
  if (!stats.sound || !window.AudioContext) return;
  if (!audioContext) {
    audioContext = new AudioContext({ latencyHint: "interactive" });
    master = audioContext.createDynamicsCompressor();
    master.threshold.value = -10;
    master.ratio.value = 5;
    master.attack.value = 0.002;
    master.release.value = 0.13;
    mixer = audioContext.createGain();
    mixer.gain.value = stats.volume / 100;
    master.connect(mixer);
    mixer.connect(audioContext.destination);
  }
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  const now = audioContext.currentTime;
  const group = which === "crit" ? "hit" : which;
  if (
    now - played[group] <
    (group === "hit" ? 0.045 : group === "crystal" ? 0.155 : group === "heart" ? 0.26 : 0.06)
  )
    return;
  played[group] = now;
  if (which === "multi") {
    // Two rounded bass impacts. Use the same volume and limiter as the other effects.
    for (const offset of [0, 0.082]) {
      const src = audioContext.createOscillator(),
        gain = audioContext.createGain();
      const start = now + offset;
      src.frequency.setValueAtTime((offset ? 245 : 185) + Math.min(5, combo) * 9, start);
      src.frequency.exponentialRampToValueAtTime(offset ? 124 : 86, start + 0.16);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volumes.multi, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.29);
      src.connect(gain);
      gain.connect(master);
      src.start(start);
      src.stop(start + 0.3);
    }
    return;
  }
  let key = which;
  if (which === "hit") {
    lastHit = (lastHit + pick([1, 2])) % 3;
    key += lastHit;
  }
  if (!buffers[key]) {
    const raw = atob(samples[key]);
    const data = new Int16Array(Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer);
    const buffer = audioContext.createBuffer(1, data.length, 24000);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) out[i] = data[i] / 32768;
    buffers[key] = buffer;
  }
  const src = audioContext.createBufferSource(),
    gain = audioContext.createGain();
  src.buffer = buffers[key];
  src.playbackRate.value =
    which === "crystal" || which === "heart"
      ? rand(0.94, 1.02)
      : rand(0.96, 1.04) + Math.min(0.18, combo * 0.013);
  gain.gain.value = volumes[which];
  src.connect(gain);
  gain.connect(master);
  src.start();
}
function audioButton() {
  $(".audio use").setAttribute("href", stats.sound ? "#sound" : "#silent");
  $(".audio").title = stats.sound ? "Выключить звук" : "Включить звук";
  $(".audio").setAttribute("aria-pressed", stats.sound);
}
audioButton();
function toggleAudio() {
  stats.sound = !stats.sound;
  if (stats.sound && !stats.volume) stats.volume = 65;
  if (mixer)
    mixer.gain.setTargetAtTime(stats.sound ? stats.volume / 100 : 0, audioContext.currentTime, 0.015);
  save();
  audioButton();
  sound("tap");
  if (state === "pause") updateVolume();
}
$(".audio").onclick = toggleAudio;
$("#full").hidden = !document.fullscreenEnabled;
$("#full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      if (mobile.matches) screen.orientation?.lock?.("landscape")?.catch(() => {});
    }
  } catch {
    $("#full").hidden = true;
  }
};
document.addEventListener("fullscreenchange", () => {
  $("#full use").setAttribute("href", document.fullscreenElement ? "#shrink" : "#expand");
  $("#full").title = document.fullscreenElement ? "Выйти из полного экрана" : "Полный экран";
});
function resetInput() {
  held.clear();
  singleShot = shooting = dashing = false;
  sticks.move = sticks.aim = null;
}
let backdropMotion, panelMotion;
const foldedPanel = { opacity: 0, transform: "translateY(10px) scale(.975)" };
function stopDialogMotion() {
  backdropMotion?.cancel();
  panelMotion?.cancel();
  backdropMotion = panelMotion = null;
}
function hideDialog() {
  if (shade.hidden || shade.inert) return;
  shade.inert = true;
  const finish = () => {
    shade.hidden = true;
    stopDialogMotion();
  };
  if (calm.matches || document.hidden) return finish();
  // Reverse from the visible frame even when Escape interrupts the entrance.
  const backdrop = getComputedStyle(shade).opacity;
  const { opacity, transform } = getComputedStyle(panel);
  stopDialogMotion();
  const timing = { duration: 155, easing: "ease-in", fill: "forwards" };
  backdropMotion = shade.animate([{ opacity: backdrop }, { opacity: 0 }], timing);
  const exit = (panelMotion = panel.animate([{ opacity, transform }, foldedPanel], timing));
  exit.onfinish = () => {
    if (exit === panelMotion) finish();
  };
}
function dialog(mode, heading, body, close = true) {
  const opening = shade.hidden || shade.inert;
  stopDialogMotion();
  shade.inert = false;
  state = mode;
  resetInput();
  $("#heading").textContent = heading;
  content.innerHTML = body;
  panel.className = mode;
  $("#dismiss").hidden = !close;
  shade.hidden = false;
  $("#hud").hidden = true;
  menu.inert = true;
  panel.scrollTop = shade.scrollTop = 0;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (!calm.matches) {
    if (opening)
      backdropMotion = shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
    panelMotion = panel.animate([foldedPanel, { opacity: 1, transform: "none" }], {
      duration: 210,
      easing: "cubic-bezier(.2,.8,.25,1)",
    });
  }
}
let mode = "online";
let lastSaved = 0;
function gameSound(key, n, slot) {
  if (slot === (match?.hero.slot ?? 0)) sound(key, n);
  else if (link?.host)
    for (const peer of link.peers.values())
      if (peer.slot === slot && peer.sounds.length < 10) peer.sounds.push([key, n]);
}
function saveRun() {
  if (!match) return;
  if (mode === "online" && link && !link.host && !link.hadRemoteFrame) return;
  if (match.over) return;
  if (updateRecords(stats, mode, match.hero)) save();
  if (mode === "solo" && match.hero.hp > 0) writeProgress("solo", checkpoint(match));
  if (mode === "online") writeProgress("online", playerProgress(match.hero));
}
function home() {
  saveRun();
  stopLink();
  syncRoomAddress("");
  state = "menu";
  match = null;
  menu.hidden = menu.inert = false;
  hideDialog();
  canvas.hidden = $("#hud").hidden = true;
  $("#best").textContent = stats.best;
  resetInput();
}
function resume() {
  state = "play";
  hideDialog();
  $("#hud").hidden = false;
  last = performance.now();
  document.activeElement?.blur();
}
function start() {
  syncRoomAddress("");
  stats.name = $("#nickname").value.trim();
  save();
  pointer = null;
  tray.hidden = true;
  const saved = readProgress("solo");
  try {
    match = saved
      ? restoreCheckpoint(saved, 0, gameSound)
      : new Match(
          stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
          gameSound,
        );
  } catch {
    match = new Match(
      stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
      gameSound,
    );
  }
  if (!match.hero.kills) stats.soloKills = 0;
  match.hero.recordAtStart ??= stats.best;
  match.hero.look = validLook(stats.look);
  match.network = false;
  showMatch();
}
function showMatch() {
  $("#networkBadge").hidden = false;
  finishSelection();
  tray.hidden = true;
  if (mode === "solo") $("#networkBadge").textContent = "Соло";
  if (!terrainReady) {
    makeTerrain();
    terrainReady = true;
  }
  menu.hidden = true;
  canvas.hidden = false;
  resize();
  camera(match.hero);
  sound("tap");
  resetInput();
  resume();
}
let terrainReady = false;
function applyTheme() {
  classic = stats.theme === "classic";
  document.documentElement.toggleAttribute("data-classic", classic);
  ink = classic ? "#192844" : "#303838";
  $("#sandStyle").media = classic ? "not all" : "all";
  $("#classicStyle").media = classic ? "all" : "not all";
  $("#logo").src = classic ? "assets/bowrush.svg" : "assets/archer.svg";
  document.querySelector('meta[name="theme-color"]').content = classic ? "#178be7" : "#e6dfce";
  document.querySelectorAll(".themeSwitch").forEach((button) => {
    button.textContent = "Тема · " + (classic ? "Классика" : "Песчаный двор") + "  ⇄";
    button.onclick = () => {
      stats.theme = classic ? "sand" : "classic";
      save();
      applyTheme();
    };
  });
  terrainReady = false;
  if (match) {
    makeTerrain();
    terrainReady = true;
    if (state === "pause") draw(match, sticks);
  }
}
for (let i = 0; i < 24; i++) {
  const bit = document.createElement("span");
  if (i < 5) bit.className = "leaf";
  bit.style.cssText =
    "top:" +
    rand(0, 89) +
    "%;left:" +
    rand(15, 120) +
    "%;animation-duration:" +
    rand(6, 14) +
    "s;animation-delay:-" +
    rand(0, 14) +
    "s";
  $("#wind").append(bit);
}

applyTheme();
if ("requestIdleCallback" in window) {
  requestIdleCallback(() => {
    if (terrainReady) return;
    makeTerrain();
    terrainReady = true;
  });
}
$("#start").onsubmit = (e) => {
  e.preventDefault();
  if (mode === "online") joinArena();
  else start();
};
function syncRoomAddress(code) {
  const hash = code ? "#room=" + code : "";
  if (location.hash !== hash) {
    const url = new URL(location.href);
    url.hash = hash;
    history.replaceState(history.state, "", url);
  }
}
function joinArena(code = "", creator = false) {
  syncRoomAddress(code);
  stats.name = $("#nickname").value.trim();
  save();
  match = null;
  if (!code) {
    dialog(
      "room",
      "Поиск арены",
      '<p id="networkStatus">Подключение…</p><button id="cancel" class="blue">Отмена</button>',
    );
    $("#cancel").onclick = home;
  }
  publicPlay(0, code, creator);
}
const validRoomCode = (code) => /^[A-Z0-9]{4,12}$/.test(code);
function friendRoom(initial = "") {
  dialog(
    "friends",
    "С друзьями · WIP",
    '<p class="wip">Комнаты по коду в разработке. Подключение может не сработать.</p><form id="friendForm"><label for="friendName">Твой ник</label><input id="friendName" maxlength="14" placeholder="Лучник" autocomplete="off">' +
      '<label for="friendCode">Код комнаты</label><input id="friendCode" required placeholder="Код из приглашения" autocomplete="off" spellcheck="false" autocapitalize="characters">' +
      '<button class="gold">Войти по коду</button></form>' +
      (initial ? "" : '<button class="blue" id="create">Создать комнату</button>'),
  );
  const field = $("#friendCode");
  field.value = initial;
  if (initial && initial.length < 12)
    field.insertAdjacentHTML(
      "afterend",
      '<p class="oldInvite">Приглашение старой версии. Попросите создателя прислать новый код из 12 знаков.</p>',
    );
  $("#friendName").value = $("#nickname").value;
  function enter(code, creator) {
    $("#nickname").value = $("#friendName").value.trim();
    $("#online").click();
    joinArena(code, creator);
  }
  field.oninput = () => {
    field.setCustomValidity("");
    $(".oldInvite")?.remove();
  };
  $("#friendForm").onsubmit = (e) => {
    e.preventDefault();
    let code = field.value.trim();
    if (code.includes("#")) code = new URLSearchParams(code.split("#")[1]).get("room") || "";
    code = code.trim().toUpperCase();
    if (!validRoomCode(code) || code.length !== 12) {
      field.setCustomValidity("Нужен новый код из 12 латинских букв или цифр");
      field.reportValidity();
      return;
    }
    enter(code, false);
  };
  if ($("#create"))
    $("#create").onclick = () =>
      enter(
        Array.from(
          crypto.getRandomValues(new Uint8Array(12)),
          (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
        ).join(""),
        true,
      );
}
function bindCopyRoom(code) {
  const button = $("#copyRoom");
  const url = new URL(location.href);
  url.hash = "room=" + code;
  const label = button.textContent;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      button.textContent = "Ссылка скопирована · WIP";
      setTimeout(() => (button.textContent = label), 1800);
    } catch {
      window.prompt("Ссылка на комнату · WIP", url.href);
    }
  };
}
function showLobby(s) {
  canvas.hidden = true;
  menu.hidden = false;
  dialog(
    "room",
    "Лобби · WIP",
    '<div class="lobby"><div class="invite"><div class="roomKey">' +
      s.code +
      "</div>" +
      '<button id="copyRoom">Скопировать ссылку · WIP</button>' +
      '<p role="status" id="networkStatus">Подключение…</p></div>' +
      '<div class="roomList"><div id="roomCount"></div><div id="roomMembers"></div></div>' +
      '<div class="roomActions">' +
      (s.creator && !s.started ? '<button class="gold" disabled id="launch">Начать бой</button>' : "") +
      '<button class="blue" id="cancel">Выйти</button></div></div>',
  );
  bindCopyRoom(s.code);
  $("#cancel").onclick = home;
  if ($("#launch")) $("#launch").onclick = () => startPrivateMatch(s);
  refreshLobby(s);
}
function refreshLobby(s) {
  if (link !== s || state !== "room" || !$("#roomMembers")) return;
  const direct = s.ready ? s.room.getTopology().directPeerIds : [];
  const roster = [
    [
      stats.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer"),
      s.creator ? "Вы · Создатель" : "Вы",
    ],
  ];
  for (const [id, p] of s.known) {
    const role = p.host ? "Хост" : p.creator ? "Создатель" : "";
    const path = direct.includes(id) ? "Напрямую" : "Через игрока";
    roster.push([
      String(p.name || (typeof isRussian === "undefined" || isRussian ? "Лучник" : "Archer")).slice(0, 14),
      [role, path].filter(Boolean).join(" · "),
    ]);
  }
  const key = JSON.stringify(roster);
  const list = $("#roomMembers");
  if (list.dataset.members !== key) {
    list.dataset.members = key;
    $("#roomCount").textContent = "Игроки  " + roster.length + " / " + CAPACITY;
    list.innerHTML = roster.map(([name, details]) => row(name, details)).join("");
  }
  const launch = $("#launch");
  if (launch)
    launch.disabled =
      !s.ready ||
      !!s.startFor ||
      s.started ||
      roster.length > CAPACITY ||
      [...s.known.values()].some((p) => p.creator || p.host);
}
function refreshPlayers() {
  if (!link || !match || state !== "pause" || !$("#players")) return;
  const players = match.list.filter((a) => !a.id);
  const host = link.host ? match.hero.slot : link.known.get(link.peer)?.hostSlot;
  const names = players.map((a) => a.name + (a.slot === host ? translateText(" (хост)") : "")).join(" · ");
  if ($("#players").textContent !== names) $("#players").textContent = names;
  const caption =
    (link.host || link.hadRemoteFrame ? "Бой продолжается" : "Подключение…") +
    " · Игроков " +
    players.length +
    " · Ботов " +
    (CAPACITY - players.length);
  if ($("#playerCount").textContent !== caption) $("#playerCount").textContent = caption;
}
$("#character").onclick = openWardrobe;
$("#friends").onclick = () => friendRoom();
function openInvite() {
  const raw = new URLSearchParams(location.hash.slice(1)).get("room");
  const code = (raw || "").trim().toUpperCase();
  if (!validRoomCode(code)) {
    syncRoomAddress(link?.code || "");
    return;
  }
  if (link?.code === code) {
    syncRoomAddress(code);
    return;
  }
  if (link || state === "play" || state === "pause") {
    syncRoomAddress(link?.code || "");
    if (!window.confirm("Выйти из текущей игры и открыть приглашение в " + code + "?")) return;
    home();
  }
  syncRoomAddress(code);
  friendRoom(code);
}
window.addEventListener("hashchange", openInvite);

for (const [id, value] of [
  ["#online", "online"],
  ["#room", "solo"],
]) {
  $(id).onclick = () => {
    mode = value;
    $("#online").setAttribute("aria-pressed", mode === "online");
    $("#room").setAttribute("aria-pressed", mode === "solo");
  };
}
function row(key, value) {
  const div = document.createElement("div");
  div.className = "line";
  div.append(document.createElement("span"), document.createElement("b"));
  div.firstChild.textContent = key;
  div.lastChild.textContent = value;
  return div.outerHTML;
}
$("#record").onclick = () => {
  sound("tap");
  dialog(
    "stats",
    "Статистика",
    row("Рекорд за одну жизнь", stats.best) +
      row("Завершено забегов", stats.games) +
      row("Лучшая серия", stats.combo) +
      row("Всего убийств", stats.total) +
      '<button class="gold" id="ok">Понятно</button>',
  );
  $("#ok").onclick = home;
};
$("#help").onclick = () => {
  sound("tap");
  dialog(
    "how",
    "Как играть",
    "<p>Попадания подряд дают до +30% урона. В сети каждый играет за себя.</p>" +
      (touch
        ? row("Движение", "Левый стик") + row("Стрельба", "Правый стик") + row("Рывок", "Молния")
        : row("Движение", "WASD / стрелки") +
          row("Прицел", "Мышь") +
          row("Стрельба", "Зажми ЛКМ") +
          row("Рывок", "Пробел") +
          row("Усиления", "1 • 2 • 3") +
          row("Пауза", "Esc")) +
      '<p>Рывок проходит сквозь стены и лаву. Драконы дают опыт. Выходи из красных кругов до взрыва. С 15-го уровня драконы атакуют по всей карте.</p><p>Переброс обновляется каждые 5 уровней. На уровнях 7, 14, 21 и далее можно вместо усиления снять все ранги неудобного навыка. Он сможет выпасть снова.</p><p>Совмещай навыки для эволюций. С 20-го уровня доступны мифические карты со штрафами.</p><button id="ok" class="blue">Понятно</button>',
  );
  $("#ok").onclick = home;
};
let buildVersion;
function drawBuild(force = false) {
  const a = match.hero;
  const panel = $("#build");
  const level = a.level - Math.max(0, a.pending - 1);
  const signature = [a.version, a.hp > 0, level, a.reroll].join("/");
  if (!panel || (!force && signature === buildVersion)) return;
  buildVersion = signature;
  panel.innerHTML = '<div class="skills"></div>';
  const skills = panel.querySelector(".skills");
  for (const u of upgrades) {
    const name = u[0],
      count = rankOf(a, name);
    if (!count) continue;
    const item = document.createElement("span");
    const inactive =
      (u.evolution && !u[6](a)) ||
      (name === "Гравитация" && !a.skills["Орбита"]) ||
      (name === "Спутники" && !a.skills["Орбита"] && !a.skills["Фантом"]);
    item.textContent = name + (count > 1 ? " ×" + count : "") + (inactive ? " · неактивно" : "");
    skills.append(item);
  }
}
function runReport(r) {
  if (!r) return "";
  const time = Math.floor(r.seconds);
  return (
    row("Время жизни", Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0")) +
    row("Урон нанесён / получен", Math.round(r.damage) + " / " + Math.round(r.taken)) +
    row(
      "Точность",
      r.shots ? Math.round((100 * r.hits) / r.shots) + "%  ·  " + r.hits + " / " + r.shots : "—",
    ) +
    row("Сильнейший удар", Math.round(r.peak)) +
    row("Заработано", r.earned + " XP") +
    row("Оставлено на арене", r.lost + " XP") +
    row("Ценнейшая цель", r.victim ? r.victim + " · " + r.prize + " XP" : "—")
  );
}
function pause() {
  if (state !== "play") return;
  closeRemovals();

  dialog(
    "pause",
    link ? "Онлайн" : "Пауза",
    '<div class="runInfo">' +
      (link ? '<p id="playerCount"></p>' : "") +
      (link?.code ? '<button id="copyRoom">WIP · Код ' + link.code + " · Скопировать ссылку</button>" : "") +
      (link ? '<p id="players"></p>' : "") +
      row("Счёт / смерти", match.hero.kills + " / " + match.hero.deaths) +
      row("Убийства / XP за жизнь", match.hero.lifeKills + " / " + match.hero.lifeXP) +
      row("Драконов", match.hero.dragons) +
      row("Уровень", match.hero.level) +
      '<div id="build"></div></div>' +
      (match.hero.lastRun
        ? "<details><summary>Прошлая жизнь</summary><div>" +
          runReport(match.hero.lastRun) +
          "</div></details>"
        : "") +
      "<details><summary>Награды на арене</summary><div class='recipes'>" +
      row("Кристаллы", "1 · 3 · 7 · 15 · 35 · 75 · 150 · 300 XP") +
      row("Наследство", "70% опыта за жизнь") +
      row("Песочные часы", "XP постепенно перейдёт в уровни") +
      row("Крест / бирюзовое кольцо", "Место гибели / носитель наследства") +
      row("Золотая лихорадка", "20 секунд добычи в центре") +
      row("Крупный ромб на карте", "Россыпь кристаллов") +
      row("Золотой круг", "Полное логово") +
      row("Корона", "От +25% за 5 убийств") +
      row("Череп", "Месть · ×2 XP и +20% HP") +
      row("Серия за 4 секунды", "+25% за цель, до +100%") +
      row("Помощь", "За урон в последние 6 с") +
      classNames
        .slice(1)
        .map((name, i) => row(name, "×" + classReward[i + 1] + " XP"))
        .join("") +
      "</div></details>" +
      "<details><summary>Как открыть эволюции</summary><div class='recipes'>" +
      upgrades
        .filter((u) => u.evolution)
        .map((u) =>
          row(
            u[0],
            u.needs
              .map((name) => name + ["", "", " II", " III", " IV", " V"][u.requirements[name]])
              .join(" + "),
          ),
        )
        .join("") +
      "</div></details>" +
      '<div class="runSettings"><button class="themeSwitch" id="pauseTheme"></button>' +
      '<div class="volume"><button id="mute" aria-label="Переключить звук"><svg><use href="#sound"/></svg></button><input id="volume" aria-label="Громкость" type="range" min="0" max="100"><output id="percent"></output></div>' +
      '<div class="actions"><button class="gold" id="go">Продолжить</button><button class="blue" id="exit">В меню</button></div></div>',
  );

  refreshPlayers();
  if (link?.code) bindCopyRoom(link.code);
  drawBuild(true);
  $("#pauseTheme").textContent = $("#theme").textContent;
  $("#pauseTheme").onclick = $("#theme").onclick;
  $("#go").onclick = resume;
  $("#exit").onclick = home;
  $("#mute").onclick = toggleAudio;
  updateVolume();
  $("#volume").oninput = (e) => {
    stats.volume = Number(e.target.value);
    stats.sound = stats.volume > 0;
    if (mixer) mixer.gain.setTargetAtTime(stats.volume / 100, audioContext.currentTime, 0.015);
    updateVolume();
    audioButton();
    save();
  };
  $("#volume").onchange = () => sound("hit");
}
function updateVolume() {
  const v = stats.sound ? stats.volume : 0;
  $("#volume").value = v;
  $("#percent").textContent = v + "%";
  $("#mute use").setAttribute("href", v ? "#sound" : "#silent");
}
$("#pause").onclick = pause;
function dismiss() {
  if (state === "pause") resume();
  else if (
    state === "wardrobe" ||
    state === "how" ||
    state === "stats" ||
    state === "end" ||
    state === "friends" ||
    state === "room"
  )
    home();
}
$("#dismiss").onclick = dismiss;
shade.onclick = (e) => {
  if (e.target === shade && state !== "end") dismiss();
};
const tray = $("#tray");
let shownChoices, selection;
function finishSelection() {
  closeRemovals();
  selection = null;
  tray.classList.remove("picked");
  tray.inert = false;
  shownChoices = null;
}
const removals = $("#removals");
function closeRemovals() {
  removals.hidden = true;
  $("#removalList").replaceChildren();
}
$("#closeRemovals").onclick = closeRemovals;
function toggleRemovals(i) {
  if (!removals.hidden) return closeRemovals();
  const version = match.hero.version;
  for (const u of exileOptions(match.hero)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = u[0] + " ×" + rankOf(match.hero, u[0]);
    button.onclick = () => {
      if (match.hero.version === version) choose(i, cardId(u));
    };
    $("#removalList").append(button);
  }
  removals.hidden = false;
  $("#removalList").scrollTop = 0;
}
function showSelection(i, removalId) {
  const card = $("#choices").children[i];
  if (!card) return;
  selection = { match, until: performance.now() + 360 };
  tray.inert = true;
  card.classList.add("selected");
  const exile = card.classList.contains("removal");
  card.querySelector("small").textContent = exile ? "✓ Снято" : "✓ Взято";
  if (exile) card.querySelector("strong").textContent = upgrades[removalId][0];
  const text = card.querySelector("span");
  text.lastChild.textContent = exile
    ? "Все ранги сняты"
    : "Ранг " + (rankOf(match.hero, match.choices[i][0]) + 1);
  tray.classList.add("picked");
}
function choose(i, removalId) {
  if (selection || state !== "play" || !match.choices[i] || performance.now() - choosingAt < 140) return;
  if (match.choices[i] === exileCard) {
    if (removalId === undefined) return toggleRemovals(i);
    if (!exileOptions(match.hero).includes(upgrades[removalId])) return;
  }
  closeRemovals();
  showSelection(i, removalId);
  if (link && !link.host) {
    sendNet({ pick: i, version: link.version, removalId });
    sound("tap");
    return;
  }
  match.choose(i, match.hero, removalId);
  sound("tap");
  syncTray();
}
function revise(i) {
  if (selection || state !== "play" || performance.now() - choosingAt < 140) return;
  if (link && !link.host) sendNet({ revise: i, version: link.version });
  else match.revise(match.hero, i);
  syncTray();
}
$("#reroll").onclick = () => revise(-1);
function syncTray() {
  if (selection) {
    if (selection.match === match && performance.now() < selection.until && match.hero.hp > 0) return;
    finishSelection();
  }
  if (!match.choices.length || match.hero.hp <= 0) {
    if (!removals.hidden) closeRemovals();
    tray.hidden = true;
    return;
  }
  tray.hidden = false;
  $("#badge").textContent =
    "УРОВЕНЬ " +
    (match.hero.level - match.pending + 1) +
    (match.pending > 1 ? "  •  ВЫБОР ×" + match.pending : "");
  if (shownChoices === match.choices) return;
  const level = match.hero.level - match.pending + 1;
  const reroll = $("#reroll");
  reroll.disabled = !canReroll(match.hero);
  reroll.hidden = !!match.hero.reroll && reroll.disabled;
  reroll.textContent = match.hero.reroll ? "Переброс 1/1" : "Переброс 0/1 · ур. " + (level + 5 - (level % 5));
  closeRemovals();
  shownChoices = match.choices;
  choosingAt = performance.now();
  $("#choices").innerHTML = match.choices
    .map(([name, desc, , color, d], i) => {
      const exile = match.choices[i] === exileCard;
      const rank = (match.hero.skills[name] || 0) + (exile ? 0 : 1);
      const u = match.choices[i],
        rarity = tiers[u.tier];

      const label = exile ? "Изгнание" : u.evolution ? "Эволюция" : rarity.name;
      if (name === "Орбита")
        desc = rank + " " + (rank === 1 ? "оборот" : rank === 5 ? "оборотов" : "оборота") + " вокруг тебя";
      if (name === "Живучесть")
        desc =
          "+" +
          Math.round(
            40 *
              healthFactor({
                giant: match.hero.skills["Гигантизм"],
                glass: match.hero.skills["Стеклянная пушка"],
                colossus: match.hero.skills["Колосс"],
              }),
          ) +
          " здоровья и лечение";
      if (u.evolution && rank > 1) desc += " · Сила ×" + (1 + 0.25 * Math.log2(rank)).toFixed(2);
      if (exile) desc = "Открыть список · " + exileOptions(match.hero).length;
      return `<div class="card${exile ? " removal" : ""}" data-tier="${u.tier}">
        <button class="pick"><kbd>${i + 1}</kbd>
        <svg viewBox="-10 -4 68 72"><path d="${d}" stroke-width="4" fill="none"/></svg>
        <span><small>${label}</small><strong>${name}${rank > 1 ? " " + rank : ""}</strong>${desc}</span></button>
        </div>`;
    })
    .join("");

  tray.querySelectorAll(".pick").forEach((el, i) => (el.onclick = () => choose(i)));
}
function end() {
  if (mode === "solo") writeProgress("solo", null);
  stopLink();
  const score = match.hero.kills,
    record = score > match.hero.recordAtStart && score >= stats.best;
  updateRecords(stats, "solo", match.hero);
  stats.games++;
  stats.soloKills = 0;
  save();
  const message =
    match.finisher === "Лава"
      ? translateText("Ты попал в лаву")
      : translateText("Тебя сразил ") + match.finisher;
  dialog(
    "end",
    "Конец боя",
    '<p id="result"></p>' +
      row("Счёт", score) +
      row("Драконов", match.hero.dragons) +
      row("Уровень", match.hero.level) +
      runReport(match.hero.lastRun) +
      row("Лучшая серия", match.bestCombo) +
      row(record ? "Новый рекорд!" : "Рекорд", stats.best) +
      '<button id="again" class="gold">Ещё раз</button><button id="exit" class="blue">В меню</button>',
  );
  $("#result").textContent = message;
  $("#again").onclick = start;
  $("#exit").onclick = home;
}
window.addEventListener("keydown", (e) => {
  if (rotateNotice.open) return;
  if (state === "play" && e.code === "Escape" && !removals.hidden) {
    closeRemovals();
    return;
  }
  if (e.code === "Escape" || (e.code === "KeyP" && ["play", "pause"].includes(state))) {
    if (!e.repeat) {
      if (state === "play") pause();
      else dismiss();
    }
    return;
  }
  if (state === "play" && !e.repeat && /^Digit[123]$/.test(e.code)) choose(Number(e.code.slice(-1)) - 1);
  if (state !== "play") return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "Space" && !e.repeat) dashing = true;
  held.add(e.code);
});
window.addEventListener("keyup", (e) => held.delete(e.code));
window.addEventListener("blur", pause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    saveRun();
  }
});
window.addEventListener("pagehide", saveRun);
const rotateNotice = $("#rotateNotice");
rotateNotice.oncancel = (e) => e.preventDefault();
function layoutChanged() {
  const blocked = mobile.matches && innerHeight >= innerWidth;
  if (blocked !== rotateNotice.open) {
    resetInput();
    pointer = null;
    if (blocked) {
      document.activeElement?.blur();
      rotateNotice.showModal();
    } else {
      rotateNotice.close();
    }
  }
  if (blocked)
    $("#rotateStatus").textContent = link
      ? match
        ? "Онлайн-бой продолжается"
        : "Лобби доступно в горизонтальном режиме"
      : match && state === "play"
        ? "Бой на паузе"
        : "";
  resize();
}
window.addEventListener("resize", layoutChanged);
mobile.addEventListener("change", layoutChanged);
canvas.onpointerleave = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) pointer = null;
};
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
$("#dash").onpointerdown = (e) => {
  e.preventDefault();
  if (state === "play") dashing = true;
};
canvas.onpointerdown = (e) => {
  if (state !== "play") return;
  if (e.pointerType === "touch") pointer = null;
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    const side = e.clientX < vw / 2 ? "move" : "aim";
    if (!sticks[side]) sticks[side] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  } else if (!e.button) {
    singleShot = shooting = true;
    pointer = { x: e.clientX, y: e.clientY };
  }
};
canvas.onpointermove = (e) => {
  if (state !== "play") return;
  if (e.pointerType !== "touch") {
    pointer = { x: e.clientX, y: e.clientY };
    return;
  }
  for (const s of Object.values(sticks)) {
    if (s?.id !== e.pointerId) continue;
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y,
      len = Math.max(stickRange(), Math.hypot(dx, dy));
    s.dx = dx / len;
    s.dy = dy / len;
  }
};
canvas.onlostpointercapture =
  canvas.onpointercancel =
  canvas.onpointerup =
    (e) => {
      if (e.pointerType !== "touch") shooting = false;
      for (const k of Object.keys(sticks)) if (sticks[k]?.id === e.pointerId) sticks[k] = null;
    };
function controls() {
  if (rotateNotice.open) return idleInput();
  const down = (a, b) => Number(held.has(a) || held.has(b));
  const x = sticks.move?.dx ?? down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
  const y = sticks.move?.dy ?? down("KeyS", "ArrowDown") - down("KeyW", "ArrowUp");
  const len = Math.max(1, Math.hypot(x, y));
  const hero = match.hero;
  let aim = hero.aim,
    fire = shooting || singleShot;
  if (sticks.aim) {
    const { dx, dy } = sticks.aim;
    if (Math.hypot(dx, dy) > 0.14) {
      aim = Math.atan2(dy, dx);
      fire = true;
    }
  } else if (pointer) {
    aim = Math.atan2(pointer.y / zoom + camY - hero.y, pointer.x / zoom + camX - hero.x);
  } else if (x || y) aim = Math.atan2(y, x);
  return { x: x / len, y: y / len, aim, fire, dash: dashing };
}
let last = performance.now();
function update(now, paint = true) {
  const active = state === "play" && !rotateNotice.open;
  const onlineBattle = link && match && (state === "play" || state === "pause");
  if (!active && !onlineBattle) {
    last = now;
    return;
  }
  const dt = clamp((now - last) / 1000, 0, document.hidden ? 1 : 0.25);
  if (link && !link.host) guestFrame(now, dt);
  else {
    const input = active ? controls() : idleInput();
    const steps = stepsFor(match, dt);
    for (let i = 0; i < steps; i++) {
      if (link?.host) remoteInputs(match, link);
      match.tick(STEP, input);
      singleShot = dashing = input.dash = false;
    }
    const a = match.hero;
    if (link?.host) hostFrame(now);
    if (paint && !active && !document.hidden) draw(match, sticks);
    if (active && paint) {
      $("#dash").style.setProperty("--cool", Math.max(0, (100 * a.dashWait) / a.recharge) + "%");
      draw(match, sticks);
      if (match.over) end();
      else syncTray();
    }
  }
  if (paint && state === "pause" && link && !document.hidden) drawBuild();
  // Capture a completed life even if the respawn timer runs while the tab is in the background.
  if (link && match && match.hero.deaths > (stats.onlineDeaths || 0)) saveRun();
  last = now;
}
function frame(now) {
  update(performance.now());
  if (match && now - lastSaved > 3000) {
    saveRun();
    lastSaved = now;
  }
  requestAnimationFrame(frame);
}
setInterval(() => {
  if (link?.host && match) update(performance.now(), false);
}, 1000 * STEP);
requestAnimationFrame(frame);

openInvite();
layoutChanged();
