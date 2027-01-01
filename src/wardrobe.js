"use strict";

const parts = [
  [
    "Голова",
    "Капюшон",
    "Забрало",
    "Маска",
    "Корона",
    "Повязка",
    "Кабуто",
    "Череп",
    "Тюрбан",
    "Клюв",
    "Ветви",
    "Саван",
    "Ушки",
    "Рога",
  ],
  ["Лицо", "Покой", "Гнев", "Шрам", "Сияние", "Улыбка"],
  ["Одежда", "Куртка", "Латы", "Мантия", "Дымка"],
  ["Спина", "Плащ", "Шарф", "Колчан", "Перья", "Рваный плащ", "Листья", "Хвост", "Крылья"],
  ["Лук", "Дерево", "Кость", "Механика", "Магия"],
  ["Наконечник", "Клин", "Стилет", "Ромб"],
  ["Оперение", "Сокол", "Ласточка", "Феникс"],
  ["Рывок", "Пыль", "Искры", "Иней", "Акцент"],
  ["Попадание", "Свет", "Искры", "Иней", "Акцент"],
  ["Гибель", "Вспышка", "Огонь", "Лёд", "Акцент"],
];
const skinCache = new Map();
function skinOf(a) {
  const code = a.look;
  if (skinCache.has(code)) return skinCache.get(code);
  const s = validLook(code);
  const skin = {
    parts: Array.from(s.slice(0, 11), (v) => parseInt(v, 16)),
    main: "#" + s.slice(11, 17),
    trim: "#" + s.slice(17, 23),
    accent: "#" + s.slice(23),
  };
  if (skinCache.size > 100) skinCache.clear();
  skinCache.set(code, skin);
  return skin;
}
function arrowTrim(skin, color, nocked = false) {
  const [, , , , , tip, tail] = skin.parts;
  if (!nocked)
    path(
      [
        "M-26 0L-35 -6L-31 0L-35 6Z",
        "M-21 0L-29 -6H-36L-32 0L-36 6H-29Z",
        "M-20 0L-26 -5L-34 -7L-29 0L-34 7L-26 5Z",
      ][tail],
      skin.accent,
      color,
      1.5,
    );
  path(["M-6 -6L8 0L-6 6Z", "M-8 -5L10 0L-8 5L-4 0Z", "M-10 0L-3 -6L8 0L-3 6Z"][tip], color);
  if (tip === 2) path("M-6 0L-3 -3L3 0L-3 3Z", skin.accent);
}
function drawSkin(a, t) {
  const skin = skinOf(a);
  const { trim, accent } = skin,
    main = a.flash > 0 ? "#fffcef" : skin.main;
  const [head, eyes, body, back, bow, , , , , , evolve] = skin.parts;
  const level = evolve ? a.level : 1;
  const dark = "#303838",
    white = "#fff7df",
    bone = "#ead5ac";
  const mirror = (fn) => {
    for (const k of [-1, 1]) {
      c.save();
      c.scale(1, k);
      fn();
      c.restore();
    }
  };
  c.save();
  c.lineCap = c.lineJoin = "round";
  if (level >= 50) {
    oval(0, 5, 30, 22, accent + "32", accent + "ab", 1.3);
    if (level >= 75)
      for (let i = 0; i < 5; i++) {
        const u = (i * TAU) / 5 + t;
        oval(30 * Math.cos(u), 5 + 22 * Math.sin(u), 2, 2, accent, dark, 0.6);
      }
    if (level >= 100) oval(0, 5, 34, 26, "transparent", trim, 1);
  }
  // The translucent robe should reveal the arena, not the feet and wings behind the face.
  if (body === 3) {
    c.save();
    const x = -a.recoil * 25 * Math.cos(a.aim);
    const y = -a.recoil * 25 * Math.sin(a.aim);
    c.beginPath();
    c.rect(-64, -64, 128, 128);
    c.moveTo(x + 20, y);
    c.arc(x, y, 20, 0, TAU);
    c.clip("evenodd");
  }
  for (const k of [-1, 1]) {
    const y = 8 + k * Math.sin(a.walk) * 1.5;
    box(k * 8 - 5, y, 10, 13, 4, head === 11 ? main : dark, dark, 1.6);
    if (head === 11) box(k * 8 - 4, y + 8, 8, 4, 2, bone);
  }
  c.rotate(a.aim);
  c.translate(-a.recoil * 25, 0);
  if (body === 3) c.globalAlpha *= 0.76;
  c.save();
  c.rotate(Math.sin(a.walk * 0.55) * 0.07);
  switch (back) {
    case 0:
      path("M-9 -14Q-27 -12 -36 -17Q-44 0 -36 17Q-27 12 -9 14Z", trim, dark);
      break;
    case 1:
      path("M-12 -9Q-25 -5 -40 -9L-32 0L-43 9L-31 7L-35 14L-9 5Z", trim, dark);
      path("M-32 5L-17 1", null, accent, 2);
      break;
    case 2:
      box(-26, -13, 15, 28, 4, trim, dark);
      for (const x of [-23, -17]) {
        box(x, -23, 3, 14, 1, dark);
        box(x - 1, -24, 5, 8, 1, accent, dark, 1);
      }
      break;
    case 3:
      mirror(() => path("M-7 12Q-19 29 -41 26L-33 20L-42 19L-30 13L-40 11Q-29 1 -12 1Z", trim, dark));
      break;
    case 4:
      path("M-8 -12L-33 -16L-30 -8L-40 -4L-32 1L-42 14L-24 10L-27 17L-8 11Z", trim, dark);
      break;
    case 5:
      mirror(() => {
        path("M-10 6Q-18 25 -37 18Q-32 2 -10 6Z", trim, dark);
        path("M-14 7L-29 15", null, accent, 2);
      });
      break;
    case 6:
      path("M-10 9Q-41 22 -32 -8", null, dark, 11);
      path("M-10 9Q-41 22 -32 -8", null, main, 7);
      oval(-32, -8, 3.8, 4, bone);
      break;
    case 7:
      mirror(() => {
        path("M-10 9L-24 26L-43 28Q-33 19 -38 15Q-27 17 -31 5Q-16 12 -10 9Z", trim, dark);
        path("M-12 11L-24 21L-36 16", null, main, 2);
      });
      break;
  }
  c.restore();
  // Clothing adds edges to one silhouette. Only the face flips when aiming left.
  if (body === 1)
    mirror(() => {
      path("M-16 10L-14 21L-3 23L3 17L0 10Z", trim, dark);
      path("M-13 18L-6 20", null, accent, 2);
    });
  if (body === 2 || body === 3) mirror(() => path("M-10 11L-25 20L-21 6Z", main, dark));
  if (body === 3) {
    c.restore();
    c.rotate(a.aim);
    c.translate(-a.recoil * 25, 0);
    c.globalAlpha *= 0.76;
  }
  oval(0, 0, 20, 20, main, dark, 2.6);
  c.save();
  if (Math.cos(a.aim) < 0) c.scale(1, -1);
  if (head === 10) path("M-18 -9Q-38 -6 -32 11Q-24 4 -14 12Z", main, dark);
  if (head === 11) {
    path("M-15 -12L-17 -25L-3 -18M6 -18L17 -25L16 -9", main, dark, 2.5);
    path("M-13 -16L-14 -21L-8 -17M10 -17L15 -21L14 -15", trim);
  }
  if (head === 12 || head === 5) {
    path(
      "M-16 -11Q-23 -20 -13 -28Q-14 -19 -5 -17ZM5 -17Q15 -20 11 -28Q24 -22 15 -10Z",
      head === 5 ? accent : bone,
      dark,
    );
  }
  if (head === 9)
    path("M-7 -14L-14 -25L-14 -30M-14 -24L-21 -26M8 -14L14 -25V-30M14 -24L21 -26", null, dark, 3.5);
  if (head === 7) {
    path("M-18 -8Q-12 -25 6 -21L19 -12Q-1 -15 -15 0Z", bone, dark);
    path("M-16 -10Q0 -17 13 -15", null, main, 3);
  }
  if (head === 3) path("M-13 -13L-16 -24L-6 -19L0 -28L8 -19L16 -24L13 -12Z", accent, dark);
  if (head === 4 || head === 5) box(-16, -15, 33, 7, 3, trim, dark, 1.4);
  if (head === 6) path("M-10 -2Q-14 -18 6 -16Q20 -15 18 2L13 5L12 11H-3L-4 5Z", bone, dark);
  if (head !== 6) box(-10, -10, 28, 16, 8, dark);
  if (head === 2 || head === 5) path("M-9 2L5 5L17 2L12 11L4 14L-6 10Z", trim, dark, 1.5);
  if (head === 1) {
    box(-12, -12, 31, 16, 5, trim, dark);
    box(-8, -9, 25, 9, 3, dark);
    path("M0 5V11M6 5V12M12 5V9", null, dark, 2);
  }
  if (head === 8) path("M3 0L23 5L10 11L3 7Z", bone, dark);
  if (head === 11) path("M0 4H7L4 7ZM-5 5L-15 3M-5 8L-14 11M13 5L22 4M13 8L22 11", dark, dark, 1.2);
  if (head === 6) path("M1 7V11M7 7V11M2 4L5 1L7 4Z", dark, dark, 1.5);
  if (eyes === 2) path("M-6 -11L0 7", null, "#de684a", 2);
  for (const x of [-2, 10]) {
    if (head === 6) oval(x, -3, 5, 5, dark);
    if (eyes === 3 || level >= 10) oval(x, -3, 5, 5, accent + "60");
    const eye = level >= 10 || eyes === 3 || head === 6 || head === 12 ? accent : white;
    if (eyes === 4) {
      c.save();
      c.translate(x, -3);
      path("M-3 1Q0 -4 3 1", null, eye, 2.3);
      c.restore();
    } else {
      c.save();
      c.translate(x, -3);
      if (eyes === 1) c.rotate(x < 0 ? 0.48 : -0.48);
      box(-2, eyes === 1 ? -2 : -3, eyes === 1 ? 6 : 4, eyes === 1 ? 4 : 7, 1.5, eye);
      c.restore();
    }
  }
  if (head === 5 || head === 7 || level >= 100) path("M-1 -14L3 -19L7 -14L3 -9Z", accent, dark, 1.2);
  c.restore();
  path("M24 -23L20 0L24 23", null, dark, 1.4);
  const bowPath = [
    "M24 -23Q45 0 24 23",
    "M21 -24L31 -16L33 -2L33 2L31 16L21 24",
    "M24 -21L32 -13L34 0L32 13L24 21",
    "M26 -22Q24 -14 33 -10Q39 0 33 10Q24 14 26 22",
  ][bow];
  path(bowPath, null, dark, 5.3);
  path(bowPath, null, [trim, bone, main, accent][bow], 2.7);
  mirror(() => {
    if (bow === 2) oval(24, 21, 4, 4, trim, dark, 1.6);
    if (bow === 3 || level >= 20) path("M26 16L28 10L34 15L32 20Z", accent, dark, 1.3);
  });
  path("M20 0H43", null, dark, 2.6);
  c.translate(42, 0);
  arrowTrim(skin, dark, true);
  c.translate(-42, 0);
  oval(20, 0, 4, 4, head === 11 ? bone : main, dark, 1.8);
  c.restore();
}

function openWardrobe() {
  const options = (list) => list.map((name, i) => '<option value="' + i + '">' + name + "</option>").join("");
  const select = (label, id, items) =>
    "<label>" + label + '<select id="' + id + '">' + options(items) + "</select></label>";
  const tabs = ["Образ", "Снаряжение", "Эффекты"];
  dialog(
    "wardrobe",
    "Персонаж",
    `
 <div class="fitting">
 <div class="mannequin">
   <canvas id="portrait" width="600" height="490" aria-label="Предпросмотр лучника. Веди курсором, чтобы прицелиться"></canvas>
   <div class="levels"><span>Уровень</span><input id="showLevel" type="range" min="1" max="100" value="1"><output>1</output></div>
   <label class="evolve"><input type="checkbox" id="evolve"> Внешность растёт с уровнем</label>
 </div>
 <div class="controls">
   <div class="selector">${select("Готовый образ", "preset", outfits.map((o) => o[0]).concat("Свой образ"))}<button id="shuffle" aria-label="Случайный образ" title="Случайный образ">⚄</button></div>
   <div class="tabs">${tabs.map((name, i) => '<button data-tab="' + i + '">' + name + "</button>").join("")}</div>
   <div class="partGrid">${parts.map(([name, ...list], i) => select(name, "part" + i, list)).join("")}</div>
   <div class="palette">${["Основа", "Отделка", "Акцент"].map((name, i) => '<label><input id="dye' + i + '" type="color">' + name + "</label>").join("")}</div>
   <div class="slots">${select("Мои комплекты", "slot", ["I", "II", "III"])}<button id="loadFit">Надеть</button><button id="storeFit">Записать</button></div>
   <button id="applyFit" class="gold">Применить</button>
 </div>
 </div>`,
  );
  const preview = $("#portrait"),
    ctx = preview.getContext("2d");
  const preset = $("#preset"),
    level = $("#showLevel"),
    slot = $("#slot"),
    evolve = $("#evolve");
  const fields = parts.map((_, i) => $("#part" + i)),
    colors = [0, 1, 2].map((i) => $("#dye" + i));
  const actor = { aim: -0.22, walk: 0, recoil: 0, level: 1, look: validLook(stats.look) };
  const sets = Array.from({ length: 3 }, (_, i) => (stats.sets?.[i] ? validLook(stats.sets[i]) : null));
  preset.lastElementChild.disabled = true;
  function tab(i) {
    fields.forEach((f, j) => (f.parentElement.hidden = (j < 4 ? 0 : j < 7 ? 1 : 2) !== i));
    for (const b of content.querySelectorAll("[data-tab]"))
      b.setAttribute("aria-pressed", Number(b.dataset.tab) === i);
  }
  for (const b of content.querySelectorAll("[data-tab]")) b.onclick = () => tab(Number(b.dataset.tab));
  tab(0);
  function identify() {
    const i = outfits.findIndex(
      (o) =>
        outfitCode(o).slice(0, 10) + outfitCode(o).slice(11) ===
        actor.look.slice(0, 10) + actor.look.slice(11),
    );
    preset.selectedIndex = i < 0 ? outfits.length : i;
  }
  function load(code) {
    actor.look = validLook(code);
    const { parts, main, trim, accent } = skinOf(actor);
    fields.forEach((f, i) => (f.selectedIndex = parts[i]));
    colors.forEach((f, i) => (f.value = [main, trim, accent][i]));
    evolve.checked = !!parts[10];
    identify();
  }
  function sync() {
    actor.look =
      fields.map((f) => f.selectedIndex.toString(16)).join("") +
      Number(evolve.checked) +
      colors.map((f) => f.value.slice(1)).join("");
    identify();
  }
  function slots() {
    sets.forEach(
      (code, i) => (slot.options[i].textContent = ["I", "II", "III"][i] + (code ? "" : " · пусто")),
    );
    $("#loadFit").disabled = !sets[slot.selectedIndex];
    $("#storeFit").textContent = "Записать";
  }
  load(actor.look);
  slots();
  slot.onchange = slots;
  $("#storeFit").onclick = () => {
    sets[slot.selectedIndex] = actor.look;
    stats.sets = sets;
    save();
    slots();
    $("#storeFit").textContent = "Записано ✓";
  };
  $("#loadFit").onclick = () => load(sets[slot.selectedIndex]);
  $("#applyFit").onclick = () => {
    stats.look = actor.look;
    save();
    home();
  };
  preset.onchange = () => load(outfitCode(outfits[preset.selectedIndex]));
  $("#shuffle").onclick = () => load(outfitCode(pick(outfits.filter((o) => outfitCode(o) !== actor.look))));
  for (const field of [...fields, ...colors, evolve]) field.oninput = sync;
  level.oninput = () => {
    actor.level = Number(level.value);
    $(".levels output").value = level.value;
  };
  preview.onpointermove = preview.onpointerdown = (e) => {
    const r = preview.getBoundingClientRect();
    actor.aim = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  function frame(now) {
    if (state !== "wardrobe" || !preview.isConnected) return;
    const old = c;
    c = ctx;
    const t = calm.matches ? 0 : now / 1000;
    c.clearRect(0, 0, 600, 490);
    c.save();
    try {
      c.translate(300, 245);
      c.scale(5.2, 5.2);
      oval(0, 19, 25, 6, "#59422822");
      actor.walk = t * 3;
      drawSkin(actor, t);
      if (!fields[4].parentElement.hidden) {
        c.save();
        c.translate(13, 36);
        c.scale(0.82, 0.82);
        path("M-34 0H0", null, "#303838", 3);
        arrowTrim(skinOf(actor), "#303838");
        c.restore();
      }
      c.rotate(actor.aim);
      for (let i = 0; i < 3; i++) {
        if (fields[7 + i].parentElement.hidden || !fields[7 + i].matches(":focus")) continue;
        const phase = (t * 0.7 + i / 3) % 1;
        c.globalAlpha = 1 - phase;
        for (let j = 0; j < 7; j++) {
          const d = (TAU * j) / 7;
          oval(
            [-30, 42, 0][i] + Math.cos(d) * phase * (i === 2 ? 44 : 14),
            Math.sin(d) * phase * (i === 2 ? 44 : 14),
            1.3,
            1.3,
            effectColor(actor, 7 + i, skinOf(actor).trim),
          );
        }
      }
    } finally {
      c.restore();
      c = old;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
