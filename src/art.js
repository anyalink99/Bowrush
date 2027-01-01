"use strict";

const canvas = document.querySelector("#arena");
let c = canvas.getContext("2d"),
  vw,
  vh,
  zoom,
  dpr,
  camX,
  camY;
let classic = false,
  ink = "#303838";
const mobile = matchMedia("(pointer:coarse) and (hover:none)");
const phoneLayout = () => mobile.matches && vw > vh;
const safe = { left: 0, right: 0, bottom: 0, top: 0 };
const railSize = () => clamp(vw * 0.16, 112, 158);
const stickRange = () => (phoneLayout() ? railSize() * 0.32 : 42);
const touch = matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0;
const terrain = document.createElement("canvas");
const paths = new Map();
function path(d, fill, stroke, width = 2) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  const p = paths.get(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke(p);
  }
}
function box(x, y, w, h, r, fill, stroke, width = 2) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function oval(x, y, w, h, fill, stroke, width = 2) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function title(str, x, y, size, color = "white", align = "center", border = ink) {
  if (
    typeof str === "string" &&
    typeof translateText === "function" &&
    !match?.list?.some((a) => str === a.name || str.startsWith(a.name + " ·"))
  )
    str = translateText(str);
  c.font = size + "px Nunito, sans-serif";
  c.textAlign = align;
  c.textBaseline = "middle";
  if (border) {
    c.strokeStyle = border;
    c.lineWidth = Math.max(3, size / 5);
    c.strokeText(str, x, y + 1);
  }
  c.fillStyle = color;
  c.fillText(str, x, y);
}
function bar(x, y, w, h, f, color) {
  box(x, y, w, h, h / 2, ink);
  if (f > 0) {
    const len = Math.max(2, (w - 5) * Math.min(1, f));
    box(x + 2.5, y + 2.5, len, h - 5, h / 2, color);
    if (h > 9) box(x + 3, y + 3, len - 1, 2, 2, "#fff8");
  }
}
function animatedRifts(m, visible) {
  for (const side of [0, 1]) {
    for (let i = 0; i < 34; i++) {
      const phase = (m.time * (0.45 + (i % 6) * 0.08) + i * 0.371) % 1;
      const y = ((i * 173) % H) - 40 * phase;
      if (bridgeAt(y)) continue;
      const x = riverX(y, side) + Math.sin(i * 31.4 + i * 0.7) * 56;
      if (!visible({ x, y }, 12)) continue;
      const size = Math.sin(phase * Math.PI) * 4;
      oval(x, y, size, size * 1.35, "#fff696");
    }
  }
  for (const z of m.hazards) {
    const f = clamp(1 - z.t / z.duration, 0, 1);
    oval(z.x, z.y, z.r, z.r, "#9d111449", "#931027", 5);
    oval(z.x, z.y, z.r * f, z.r * f, "#ff3e1f87");
    oval(z.x, z.y, z.r - 2, z.r - 2, "transparent", "#fff091", 2);
    title("!", z.x, z.y, 31, "#fff2a1");
  }
}
function dragon(a, t) {
  const red = a.flash > 0 ? "#fff6b8" : classic ? a.color : "#a45342",
    shadow = "#301e39";
  c.save();
  c.translate(a.x, a.y);
  oval(0, 21, 75, 37, "#1d1223aa");
  const flap = Math.sin(t * 3 + a.id) * 0.115;
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.rotate(flap);
    path("M20 6Q48 -88 97 -65L83 -53Q120 -32 108 22Q83 -1 76 24Q57 8 44 31Z", red, shadow, 4);
    path("M47 -12L78 -48L98 3L74 0L63 9Z", "#7a2547", shadow, 2.5);
    path("M75 -47L73 2M42 3L73 -48L93 -27", null, "#ffad52", 4);
    c.restore();
  }
  oval(0, 8, 50, 53, red, shadow, 4);
  oval(0, 20, 31, 37, "#ffb054", shadow, 3);
  for (const y of [20, 32, 44]) box(-20, y, 40, 4, 2, "#c9693a");
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    oval(41, 40, 23, 16, red, shadow, 3);
    for (let i = 0; i < 3; i++) {
      c.translate(10, 0);
      path("M16 43L20 59L26 45Z", "#fff5bc", shadow, 2);
    }
    c.restore();
  }
  c.save();
  c.translate(Math.cos(a.aim) * 10, Math.sin(t * 3) * 3 - 18 - a.recoil * 27);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    path("M20 -25Q50 -31 50 -70Q72 -24 42 -6Z", "#ffe097", shadow, 4);
    path("M44 -23L53 -33L49 -13Z", "#cd8536");
    path("M27 -4L66 -20L47 1L60 5L31 21Z", red, shadow, 3);
    c.restore();
  }
  path("M-46 -15Q-40 -46 0 -43Q42 -46 46 -15L40 19L23 38L-23 38L-40 19Z", red, shadow, 4);
  path("M-12 -37L0 -61L13 -37L0 -22Z", "#ffcd4c", shadow, 3);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    path("M7 1L36 -13Q34 16 7 11Z", "#fff482", shadow, 4);
    oval(22, 3, 3, 8, shadow);
    c.restore();
  }
  box(-25, 22, 50, 27, 12, shadow);
  path("M-18 25L-12 44L-6 25M7 25L12 44L19 25", "#fff5d5");
  box(-27, 13, 54, 18, 8, red, shadow, 3);
  for (const x of [-12, 12]) oval(x, 20, 4, 3, shadow);
  c.restore();
  for (let i = 0; i < Math.floor(a.hoard / 3.5); i++) {
    const side = i % 2 ? 1 : -1,
      j = Math.floor(i / 2);
    c.save();
    c.translate(side * (84 - 16 * j), 29 + j * 10);
    c.scale(0.7, 0.7);
    gemShape(7);
    c.restore();
  }
  title(
    translateText(a.name) + (a.hoard >= 1 ? "  +" + Math.floor(a.hoard) + " XP" : ""),
    0,
    -122,
    19,
    "#ffd26a",
  );
  bar(-67, -110, 134, 18, a.hp / a.max, "#ff453d");
  title(Math.ceil(a.hp) + " / " + a.max, 0, -101, 12);
  c.restore();
}
function makeTerrain() {
  if (classic) return classicArt.makeTerrain();
  const main = c;
  terrain.width = W + 360;
  terrain.height = H + 360;
  c = terrain.getContext("2d");
  c.translate(180, 180);
  box(-180, -180, W + 360, H + 360, 0, "#c0b49e");
  box(-5, -5, W + 10, H + 10, 9, "#e6dfce", "#978b76", 6);
  for (let x = 0; x < W; x += 54) ((c.fillStyle = "#d7cfbb"), c.fillRect(x, 0, 1, H));
  for (let y = 0; y < H; y += 54) c.fillRect(0, y, W, 1);
  for (const side of [0, 1]) {
    for (let y = 0; y < H; y++) {
      const x = Math.floor(riverX(y, side));
      for (const [w, color] of [
        [81, "#8d6351"],
        [72, "#c56847"],
        [58, "#da8053"],
      ]) {
        c.fillStyle = color;
        c.fillRect(x - w, y, w * 2, 1);
      }
    }
    for (const y of bridges) {
      const x = riverX(y, side);
      box(x - 125, y - 69, 250, 138, 4, "#79624d");
      for (let j = 0; j < 10; j++) box(x - 123 + j * 25, y - 66, 22, 132, 2, j % 2 ? "#b69a76" : "#c4a982");
      for (const sign of [-1, 1]) box(x - 125, y + sign * 64 - 3, 250, 6, 2, "#735944");
    }
  }
  for (let i = 1; i <= 180; i++) {
    const x = (i * 631.3) % W,
      y = (i * i * 73.9) % H;
    if (lava(x, y) || [0, 1].some((side) => Math.abs(x - riverX(y, side)) < 125)) continue;
    c.save();
    c.translate(x, y);
    oval(0, 2, 7, 2, "#a395742e");
    if (i % 5 === 0) path("M0 1L-6 -6L-1 -2L-2 -12L2 -3L8 -8L3 1Z", "#b9a875");
    else {
      oval(1, 0, 4, 2.4, "#c9bda4");
      oval(0, -1, 3, 1, "#d7cdb5");
      oval(-6, 2, 1.6, 1, "#c3b9a4");
    }
    c.restore();
  }
  for (const b of blocks) {
    c.save();
    c.shadowColor = "#4a372644";
    c.shadowBlur = 14;
    c.shadowOffsetY = 6;
    box(b.x, b.y + 7, b.w, b.h, 5, "#968c78");
    c.restore();
    box(b.x, b.y, b.w, b.h, 5, "#b6ab93");
    box(b.x + 5, b.y + 4, b.w - 10, 3, 2, "#ffffff32");
  }
  c = main;
}
const nameSize = (a) => Math.max(10, Math.max(16, phoneLayout() ? 12 / zoom : 0) / bodyScale(a));
const archerName = (a) => a.name + " · " + a.level;
const elementColor = (a) => (a.fire ? "#ff8535" : a.frost ? "#8ae6ff" : "#86d555");
const footsteps = new Map();
function archer(a, t) {
  if (classic) return classicArt.archer(a, t);
  const me = a === match.hero,
    col = me ? "#368492" : a.id ? "#be5745" : "#995382";
  c.save();
  c.translate(a.x, a.y);
  c.scale(bodyScale(a), bodyScale(a));
  oval(0, 15, 22, 6, "#29261c33");
  if (a.slow > 0) oval(0, 13, 25, 9, "#79d7ea99", "#32839e", 2);
  if (a.immune > 0) oval(0, 0, 29, 29, "#cbeeff66", "#fffdf1", 2.5);
  if (a.blood > 0) oval(0, 0, 32, 32, "#ac294517", "#9a3842", 2);
  if (a.wardTime > 0) oval(0, 0, 35, 35, "#ffc04424", "#cd8518", 2.8);
  if (me) path("M-6 -62H6L0 -55Z", col);
  hunterBadge(a, phoneLayout() ? -66 : -61);
  title(
    a.level >= 100 && skinOf(a).parts[10] ? "✦ " + archerName(a) + " ✦" : archerName(a),
    0,
    phoneLayout() ? -49 : -46,
    nameSize(a),
    me || a.id ? ink : "#773768",
    "center",
    "#e6dfce",
  );
  box(-29, -38, 58, 6, 3, ink);
  if (a.trail > a.hp) box(-28, -37, 56 * clamp(a.trail / a.max, 0, 1), 4, 2, "#ffcf72");
  box(-28, -37, 56 * clamp(a.hp / a.max, 0, 1), 4, 2, col);
  // Only the body reacts. Keep the name and health bar steady.
  if (a.flash > 0 && !calm.matches) {
    const kick = clamp(a.flash / 0.12, 0, 1);
    c.translate(0, -3 * kick);
    c.scale(1 + 0.16 * kick, 1 - 0.19 * kick);
  }
  if (!calm.matches && a.walk) {
    const skin = skinOf(a);
    const trail = a.dash > 0 || (a.level >= 30 && skin.parts[10]);
    const prev = footsteps.get(a.slot);
    if (!prev || prev.walk !== a.walk) {
      const samples = prev && dist(prev, a) < 90 ? prev.samples : [];
      samples.unshift({ x: a.x, y: a.y, t });
      footsteps.set(a.slot, { x: a.x, y: a.y, walk: a.walk, samples: samples.slice(0, 12) });
    }
    const scale = bodyScale(a);
    for (const p of footsteps.get(a.slot).samples) {
      const age = t - p.t;
      if (age <= 0 || age > 0.22) continue;
      c.globalAlpha = (1 - age / 0.22) * (trail ? 0.36 : 0.18);
      oval(
        (p.x - a.x) / scale,
        (p.y - a.y) / scale + 13,
        trail ? 10 : 5,
        trail ? 4 : 3,
        a.dash > 0 ? effectColor(a, 7, "#fffbdd") : trail ? skin.accent : "#ac9266",
      );
    }
    c.globalAlpha = 1;
  }
  drawSkin(a, t);
  c.restore();
}
function huntIcon(x, y, scale, skull) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (skull) {
    path("M-6 4Q-12 1 -10 -6Q-8 -13 0 -13Q9 -13 10 -6Q12 1 6 4V9H-6Z", "#fff7ea", "#542335", 2);
    for (const side of [-1, 1]) oval(4 * side, -3, 2.7, 3, "#74233c");
    path("M-2 6V9M2 6V9", null, ink, 1.7);
  } else {
    path("M-10 6L-13 -8L-5 -2L0 -11L5 -2L13 -8L10 6Z", "#ffcb34", "#583920", 2);
    path("M-8 2H8", null, "#ffef9d", 2);
    oval(0, -2, 2, 2, "#b84d23");
  }
  c.restore();
}
function hunterBadge(a, y) {
  const wanted = bounty(a.lifeKills),
    skull = match.hero.revenge === a.slot;
  if (!a.grade && !wanted && !skull) return;
  const text = [classNames[a.grade], wanted ? "+" + 100 * wanted + "%" : ""].filter(Boolean).join(" ");
  const size = Math.max(9, nameSize(a) * 0.82);
  c.font = size + "px Nunito, sans-serif";
  const width = text ? c.measureText(text).width + 8 : 0;
  const offset = a === match.hero && !classic ? -8 : 0;
  const col = ["#8a5228", "#466378", "#504687", "#a53c34", "#813568"][a.grade || 0];
  if (width) {
    box(
      -width / 2,
      y + offset - size * 0.7,
      width,
      size * 1.5,
      classic ? 7 : 3,
      col,
      classic ? ink : null,
      1,
    );
    title(text, 0, y + offset, size, a.grade === 4 ? "#ffe06e" : "white", "center", null);
  }
  if (wanted) huntIcon(-width / 2 - 9, y + offset, 0.63, false);
  if (skull) huntIcon(width ? width / 2 + 9 : 0, y + offset, 0.8, true);
}
function gemShape(value) {
  if (value >= 35) {
    const [main, edge] =
      value >= 300
        ? ["#ffd96c", "#c85628"]
        : value >= 150
          ? ["#90dcff", "#2854ac"]
          : value >= 75
            ? ["#dcadff", "#833da4"]
            : ["#8ef6c6", "#168469"];
    oval(0, 0, 24, 24, main + "55");
    path("M0 -19L14 -8L10 11L0 19L-10 11L-14 -8Z", main, edge, 2);
    path("M-14 -8L0 19L14 -8L0 -3Z", edge);
    path("M0 -16L5 -7L0 -4L-6 -7Z", "#fffae5");
    if (value >= 150) path("M-12 -14L-7 -10L0 -18L7 -10L12 -14L10 -6H-10Z", "#ffdf6e", "#a86938", 1.3);
    if (value >= 300) oval(0, 4, 6, 6, "#fff9c6", main);
    if (value > 300) title(String(value), 0, 4, 11);
    return;
  }
  const rainbow = value === 15,
    gold = value === 7;
  const size = rainbow ? 1.38 : gold ? 1.19 : 1;
  c.scale(size, size);
  const color = rainbow ? "#ff8fc7" : gold ? "#ffd441" : classic ? "#b495ff" : "#79d8d1";
  const shadow = rainbow ? "#6447a9" : gold ? "#d97c1b" : classic ? "#624bc0" : "#347d8a";
  oval(0, 0, 16, 16, gold ? "#ffd34a55" : rainbow ? "#ffe9ff8a" : "#ffffff40");
  path("M-11 -3L-6 -11H6L11 -3L0 13Z", color, classic ? ink : shadow, 1.8);
  path("M-10 -3H10L0 12Z", shadow);
  path("M-5 -3H5L0 12Z", rainbow ? "#57f3ee" : color);
  path("M-10 -3L-5 -10H1L-5 -3Z", "#fffbee");
  if (rainbow) {
    path("M5 -3H10L0 12Z", "#6794fb");
    path("M-5 -3H5L0 -10Z", "#ffdd5b");
  }
  if (gold || rainbow) path("M9 -16L11 -11L15 -10L11 -9L9 -4L8 -9L3 -10L8 -11Z", "#fffdec");
}
function crystal(d, t) {
  if (d.value > 1 || d.flight) {
    c.save();
    c.translate(d.x, d.y);
    oval(0, 8, 10, 4, "#30261536");
    const bounce =
      d.flight && !calm.matches ? Math.abs(Math.sin((d.flight * TAU) / 0.72)) * d.flight * 58 : 0;
    c.translate(0, Math.sin(t * 3 + d.phase) * 2 - bounce);
    if (d.value > 1) gemShape(d.value);
    else crystal({ ...d, x: 0, y: 0, flight: 0 }, t);
    c.restore();
    return;
  }
  if (classic) return classicArt.crystal(d, t);
  c.save();
  c.translate(d.x, d.y + Math.sin(t * 3 + d.phase) * 2);
  if (d.type === "heart")
    path("M0 10Q-18 -2 -10 -9Q-5 -13 0 -7Q7 -14 11 -7Q15 -1 0 10Z", "#c7544d", "#8c3736");
  else {
    path("M0 -9L7 0L0 10L-7 0Z", "#ecb84f", "#a58144", 1.3);
    path("M0 -8V0H-6Z", "#fffaf0");
  }
  c.restore();
}
function arrow(s) {
  if (classic) return classicArt.arrow(s);
  const a = s.owner,
    color = a === match.hero ? ink : a.id ? "#7e342b" : "#773768";
  c.save();
  c.translate(s.x, s.y);
  c.rotate(Math.atan2(s.dy, s.dx));
  const size = (a.size + 0.14 * (a.giant || 0)) * (s.secondary ? 0.84 : 1);
  c.scale(size, size);
  const elemental = a.fire || a.frost || a.poison;
  c.globalAlpha = elemental ? 0.42 : 0.21;
  path("M-4 -4L-65 0L-4 4Z", elemental ? elementColor(a) : color);
  c.globalAlpha = 1;
  path("M-34 0H0", null, color, 3.4);
  arrowTrim(skinOf(a), color);
  if (elemental) oval(-26, 0, 4, 4, elementColor(a), color, 1.3);
  c.restore();
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  if (pointer && vw && vh) {
    pointer.x *= rect.width / vw;
    pointer.y *= rect.height / vh;
  }
  vw = rect.width;
  vh = rect.height;
  const style = getComputedStyle(document.documentElement);
  for (const key of Object.keys(safe)) safe[key] = parseFloat(style.getPropertyValue("--safe-" + key)) || 0;
  dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  // Field of view depends on aspect ratio, independently of browser zoom and raster density.
  zoom = Math.max(Math.min(vw / 1160, vh / 740), vw / (W + 240), vh / 1420);
  c.setTransform(canvas.width / vw, 0, 0, canvas.height / vh, 0, 0);
  c.lineJoin = "round";
  c.lineCap = "round";
  if (match) {
    camera(match.hero);
    if (state === "pause") draw(match, sticks);
  }
}
function camera(a) {
  camX = clamp(a.x - vw / zoom / 2, -125, Math.max(-125, W - vw / zoom + 125));
  camY = clamp(a.y - vh / zoom / 2, -120, Math.max(-120, H - vh / zoom + 125));
}
function hud(m, sticks) {
  const a = m.hero,
    phone = phoneLayout(),
    small = phone || vw < 865 || vh < 510;
  const panel = classic ? "#122d50e6" : "#fffaf0eb",
    edge = classic ? ink : null,
    fg = classic ? "white" : ink,
    own = classic ? "#ffe96b" : "#267278",
    rival = classic ? "#91f7ff" : "#81386c",
    mid = (vw + safe.left - safe.right) / 2,
    top = phone ? Math.max(8, safe.top) : 9,
    len = phone
      ? clamp((vw - safe.left - safe.right) * 0.28, 155, 250)
      : small
        ? Math.min(182, vw * 0.49)
        : 252;
  const label = (str, x, y, size, color = fg, align = "center") => title(str, x, y, size, color, align, edge);
  const plate = (x, y, w, h) => box(x, y, w, h, classic ? 15 : 7, panel, edge);
  const narrow = vw < 375;
  plate(mid - len / 2 - 8, top, len + 16, phone ? 68 : small ? 77 : 62);
  label(
    "Ур. " + a.level,
    mid - len / 2 + 3,
    top + 17,
    phone ? 17 : narrow ? 12 : 15,
    classic ? "#69efff" : "#267278",
    "left",
  );
  label(
    a.xp + " / " + a.next + " XP",
    mid + len / 2 - 3,
    top + 17,
    phone ? 15 : narrow ? 11 : 13,
    fg,
    "right",
  );
  if (classic) bar(mid - len / 2, phone ? top + 28 : 41, len, small ? 12 : 16, a.xp / a.next, "#21dfff");
  else {
    box(mid - len / 2, phone ? top + 30 : 43, len, 8, 4, "#c9bfa9");
    if (a.xp > 0) box(mid - len / 2, phone ? top + 30 : 43, (len * a.xp) / a.next, 8, 4, "#368492");
  }
  const rush = m.rushEnd > m.time;
  if (rush || a.reserve > 0) {
    const line =
      (rush ? (small ? "Лихорадка · " : "Золотая лихорадка · ") + Math.ceil(m.rushEnd - m.time) + " с" : "") +
      (rush && a.reserve ? "   " : "") +
      (a.reserve ? "⌛ " + a.reserve + " XP" : "");
    const y = top + (phone ? 80 : small ? 86 : classic ? 58 : 51);
    if (small) title(line, mid, y, 12, "#ffe09c", "center", "#413930");
    else label(line, mid, y, 12, own);
  }
  const hw = small ? len : 174,
    hx = small ? mid - len / 2 : classic ? 94 : 27,
    hy = phone ? top + 53 : small ? 68 : 38;
  if (!small) plate(hx - 10, hy - 19, hw + 20, 38);
  const low = a.hp / a.max <= 0.3;
  bar(
    hx,
    hy - 10,
    hw,
    20,
    a.hp / a.max,
    classic ? (low ? "#ff5152" : "#43dc6b") : low ? "#ce5742" : "#368492",
  );
  title(
    Math.max(0, Math.ceil(a.hp)) + " / " + a.max + (a.blood >= 1 ? "  +" + Math.floor(a.blood) : ""),
    hx + hw / 2,
    hy,
    phone ? 15 : small ? 12 : 14,
  );
  if (!small) {
    const x = vw - 194,
      y = classic ? 15 : 76;
    plate(x, y, 178, 143);
    const ranking = m.list.filter((v) => !v.dragon).sort((a, b) => b.kills - a.kills || b.level - a.level);
    label(
      m.network ? "Онлайн " + ranking.filter((v) => !v.id).length + " / 14" : "Лидеры арены",
      x + 89,
      y + 21,
      16,
      classic ? "#ffdc57" : ink,
    );
    const top = ranking.slice(0, 4);
    if (!top.includes(a)) top[3] = a;
    top.forEach((v, i) => {
      const col = v === a ? own : v.id ? fg : rival,
        row = y + 50 + i * 24;
      label(ranking.indexOf(v) + 1 + ".", x + 11, row, 14, col, "left");
      let name = v.name;
      c.font = "14px Nunito, sans-serif";
      while (name.length > 1 && c.measureText(name).width > 96) name = name.slice(0, -1);
      label(name, x + 39, row, 14, col, "left");
      label(v.kills, x + 165, row, 14, col, "right");
    });
  } else {
    const x = phone ? safe.left + railSize() + 31 : classic ? vw - 40 : 39;
    const y = phone ? top : 14;
    plate(x - 29, y, 58, 40);
    label("× " + a.kills, x, y + 20, phone ? 17 : 14, classic ? "#ffdc57" : ink);
  }
  const scale = phone
      ? Math.min(0.055, (railSize() - 16) / W)
      : small
        ? Math.max(0.019, Math.min(0.043, (vw * 0.245 - 18) / W))
        : 0.071,
    mx = phone ? safe.left + 9 : small ? 9 : 18,
    my = phone ? top : small ? 89 : vh - (m.choices.length && vw < 1190 ? 280 : 134);
  plate(mx, my, W * scale, H * scale);
  for (let y = 0; y < H; y += 18)
    for (const side of [0, 1])
      box(
        mx + (riverX(y, side) - 66) * scale,
        my + y * scale,
        132 * scale,
        2,
        0,
        bridgeAt(y) ? (classic ? "#f4b372" : "#896340") : classic ? "#f75c1f" : "#d67c54",
      );
  for (const b of blocks)
    box(mx + b.x * scale, my + b.y * scale, b.w * scale, b.h * scale, 1, classic ? "#97bace66" : "#b6ab93");
  const markedSites = [];
  for (const d of m.drops) {
    if (!d.site || markedSites.some((site) => dist(site, d) < 210)) continue;
    markedSites.push(d);
    c.save();
    c.translate(mx + d.x * scale, my + d.y * scale);
    path("M0 -6L5 0L0 6L-5 0Z", "#ffe067", "#7a4c26", 1.6);
    c.restore();
  }
  if (a.grave?.until > m.time) {
    c.save();
    c.translate(mx + a.grave.x * scale, my + a.grave.y * scale);
    path("M-5 -5L5 5M5 -5L-5 5", null, ink, 5);
    path("M-5 -5L5 5M5 -5L-5 5", null, "#ffce65", 2.5);
    c.restore();
  }
  // Players stay visible when several markers overlap.
  for (const v of [...m.list].sort((u, v) => Number(!u.id) - Number(!v.id))) {
    if (v.hp <= 0) continue;
    const X = mx + v.x * scale,
      Y = my + v.y * scale;
    if (a.grave?.carrier === v.slot && a.grave.expiry > m.time) oval(X, Y, 9, 9, "#40eecc55", "#128880", 2.5);
    if (v === a && bounty(v.lifeKills)) huntIcon(X, Y - 8, small ? 0.38 : 0.45, false);
    if (v.dragon && v.hoard >= hoardLimit) oval(X, Y, 7, 7, "#ffca4b66", "#f6aa20", 2);
    if (v !== a && (a.revenge === v.slot || bounty(v.lifeKills) || v.grade === 4)) {
      huntIcon(X, Y, small ? 0.46 : 0.55, a.revenge === v.slot);
      continue;
    }
    const r = v.dragon ? 4.5 : v.id ? 2.5 : 4;
    const col = v.dragon
      ? classic
        ? "#fe9a17"
        : "#594636"
      : v.id
        ? classic
          ? "#ff6862"
          : "#be5745"
        : v === a
          ? classic
            ? "white"
            : "#368492"
          : rival;
    oval(
      mx + v.x * scale,
      my + v.y * scale,
      r,
      r,
      col,
      v === a ? (classic ? "#ffe327" : ink) : !v.id || v.dragon ? ink : null,
      1.5,
    );
  }
  if (touch) {
    for (const [side, stick] of Object.entries(sticks)) {
      const inset = phone ? railSize() / 2 : 82,
        radius = phone ? railSize() * 0.414 : 51;
      const x = stick ? stick.x : side === "move" ? safe.left + inset : vw - safe.right - inset,
        y = stick ? stick.y : vh - (phone ? safe.bottom + inset : m.choices.length && vw <= vh ? 262 : 83);
      oval(x, y, radius, radius, "#152a493d", "#fffa", 3);
      const thumb = phone ? clamp(radius * 0.47, 24, 31) : 22;
      oval(
        x + (stick?.dx || 0) * stickRange(),
        y + (stick?.dy || 0) * stickRange(),
        thumb,
        thumb,
        "#fffd",
        ink,
        2,
      );
    }
  }
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function companions(m, a = m.hero) {
  if (a.hp <= 0) return;
  if (a.shadowPos) {
    const p = a.shadowPos;
    oval(p.x, p.y, 25, 25, "#30383888");
    box(p.x - 14, p.y - 7, 28, 14, 7, ink);
    for (const x of [-7, 6]) oval(p.x + x, p.y, 2, 3, "white");
  }
  if (a.shield) {
    oval(a.x, a.y, 58, 58, "#7fffff25", "#c8ffff", 2);
    for (let i = 0; i < a.shield; i++) {
      const dir = -m.time * 2 + (i * TAU) / a.shield;
      oval(a.x + Math.cos(dir) * 58, a.y + Math.sin(dir) * 58, 6, 6, "white", "#2499d8", 3);
    }
  }
  for (let i = 0; i < a.pets; i++) {
    const p = m.satellite(i, a);
    if (!clearShot(a, p)) continue;
    c.save();
    c.translate(p.x, p.y);
    path("M-15 17V0a15 15 0 1 1 30 0V17L7 12L0 18L-7 12Z", "#865dff", ink, 2.4);
    oval(0, 0, 12, 8, ink);
    oval(-5, 0, 2, 4, "#9cffff");
    oval(5, 0, 2, 4, "#9cffff");
    c.restore();
  }
}
function effect(f) {
  c.save();
  c.globalAlpha = Math.min(1, f.life * 6);
  if (f.r) {
    if (!classic && f.impact && f.life > 0.15 && !calm.matches) {
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.impact.dir);
      const pop = (f.life - 0.15) / 0.12;
      c.globalAlpha = pop;
      const scale = (f.impact.big ? 1.32 : 1) * (1.36 - pop * 0.6);
      c.scale(scale, scale);
      path(
        "M-51 0L-11 -7L-18 -26L0 -12L16 -34L13 -6L49 0L12 6L23 24L0 11L-12 26L-10 6Z",
        "#fffbe5",
        "#a65523",
        2.1,
      );
      c.restore();
    }
    const t = 1 - f.life / 0.27;
    oval(f.x, f.y, f.r * t, f.r * t, "transparent", f.color, 6 * (1 - t) + 0.3);
    if (t < 0.48) {
      c.translate(f.x, f.y);
      c.scale(1 - t, 1 - t);
      path(
        "M0 -39L6 -11L26 -22L12 -5L40 2L9 8L17 26L0 12L-16 31L-10 5L-40 0L-10 -6L-25 -26L-5 -11Z",
        "white",
        f.color,
        4,
      );
    }
  } else if (f.to) {
    c.beginPath();
    c.moveTo(f.x, f.y);
    for (let i = 1; i < 8; i++)
      c.lineTo(f.x + ((f.to.x - f.x) * i) / 8 + rand(-9, 9), f.y + ((f.to.y - f.y) * i) / 8 + rand(-9, 9));
    c.lineTo(f.to.x, f.to.y);
    c.strokeStyle = "#2584ff";
    c.lineWidth = 8;
    c.stroke();
    c.strokeStyle = "white";
    c.lineWidth = 3;
    c.stroke();
  } else if (f.spark) {
    c.translate(f.x, f.y);
    c.rotate(Math.atan2(f.dy, f.dx));
    path("M-16 0L5 -2L13 0L5 2Z", f.color);
  } else if (f.text) {
    const size = f.size ? f.size * (1 + Math.max(0, f.life - 0.5) * 2.5) : 19;
    title(f.text, f.x, f.y, size, f.color);
  } else oval(f.x, f.y, 3, 3, f.color);
  c.restore();
}
function draw(m, sticks) {
  camera(m.hero);
  c.fillStyle = classic ? "#67d5f9" : "#c0b49e";
  c.fillRect(0, 0, vw, vh);
  c.save();
  c.scale(zoom, zoom);
  const shake = calm.matches ? 0 : m.shake;
  c.translate(-camX + rand(-shake, shake), -camY + rand(-shake, shake));
  c.drawImage(terrain, -180, -180);
  const visible = (p, pad) =>
    p.x > camX - pad && p.y > camY - pad && p.x < camX + vw / zoom + pad && p.y < camY + vh / zoom + pad;
  animatedRifts(m, visible);
  for (const z of m.zones)
    if (visible(z, z.r))
      oval(
        z.x,
        z.y,
        z.r,
        z.r,
        z.type === "fire" ? "#d9663228" : "#47345940",
        z.type === "fire" ? "#c55d363b" : "#584669",
        2,
      );
  for (const d of m.drops) if (visible(d, 22)) crystal(d, m.time);
  for (const d of m.list)
    if (d.dragon && d.hp <= 0 && visible(d, 130)) {
      title("Возрождение · " + Math.ceil(d.respawn) + " с", d.x, d.y, 15, "#ffe7bb");
    }
  for (const a of m.list)
    if (a.hp > 0 && visible(a, 150)) {
      if (a.dragon) dragon(a, m.time);
      else {
        companions(m, a);
        archer(a, m.time);
        if (a.haulUntil > m.time && (a === m.hero || a.haul >= 7)) {
          const age = 1.1 - (a.haulUntil - m.time);
          c.save();
          c.globalAlpha = clamp((1.1 - age) * 4, 0, 1);
          title("+" + a.haul + " XP", a.x, a.y + bodyScale(a) * 33 - age * 10, 16, "#ffe697");
          c.restore();
        }
      }
    }
  for (const s of m.shots) {
    if (s.hidden || !visible(s, 110)) continue;
    if (s.owner.dragon) {
      oval(s.x, s.y, 18, 18, "#ff331f77");
      oval(s.x, s.y, 12, 12, "#ff6121", "#822330", 2);
      oval(s.x, s.y, 7, 7, "#fffa8a");
      continue;
    }
    if (s.heated) oval(s.x, s.y, 10, 10, "#ff720999");
    if (s.spin) {
      const p = s.spin;
      c.save();
      c.translate(s.owner.x, s.owner.y);
      c.beginPath();
      c.arc(0, 0, p.radius, p.dir - p.rotation * 0.52, p.dir, p.rotation < 0);
      c.strokeStyle = s.owner === m.hero ? "#36849260" : "#be57454a";
      c.lineWidth = 4;
      c.stroke();
      c.restore();
    }
    arrow(s);
  }
  for (const f of m.fx) if (!f.text) effect(f);
  for (const f of m.fx) if (f.text && (f.viewer == null || f.viewer === m.hero.slot)) effect(f);
  c.restore();
  hud(m, sticks);
  if (m.hero.hp <= 0 && m.network) {
    box(vw / 2 - 160, vh / 2 - 60, 320, 120, 18, "#112346ee", ink);
    title("Возрождение через " + Math.ceil(m.hero.respawn) + " с", vw / 2, vh / 2 - 17, 21, "#ffe56a");
    title("Тебя сразил " + m.hero.finisher, vw / 2, vh / 2 + 10, 16);
    title("На арене осталось " + (m.hero.lastRun?.lost || 0) + " XP", vw / 2, vh / 2 + 36, 14, "#ffe697");
  }
  if (
    m.hero.hp > 0 &&
    m.hero.level >= 15 &&
    Number.isFinite(m.hero.huntTimer) &&
    m.list.some((a) => a.dragon && a.hp > 0)
  ) {
    const timer = Math.max(0, Math.ceil(m.hero.huntTimer));
    title(
      "ОХОТА ДРАКОНОВ  ·  " + timer + " с",
      phoneLayout() ? safe.left + 105 : vw / 2,
      phoneLayout()
        ? Math.max(8, safe.top) + Math.min(0.055, (railSize() - 16) / W) * H + 15
        : vw < 470
          ? 159
          : 135,
      14,
      timer < 3 ? "#ff7258" : "#ffd170",
    );
  }
  if (m.combo >= 2) {
    c.save();
    c.globalAlpha = Math.min(1, m.comboTime * 3);
    const cx = phoneLayout() ? vw - safe.right - 100 : vw / 2;
    title(
      "СЕРИЯ ×" + m.combo + "  +" + m.comboBonus + "%",
      cx,
      phoneLayout() ? Math.max(8, safe.top) + 74 : vw < 865 ? 104 : 96,
      phoneLayout() ? 14 : (vw < 470 ? 12 : vw < 865 ? 15 : 19) + m.pulse * (vw < 470 ? 12 : 36),
      "#ffe24b",
    );
    bar(
      cx - 53,
      phoneLayout() ? Math.max(8, safe.top) + 85 : vw < 865 ? 117 : 112,
      106,
      8,
      m.comboTime / 1.65,
      "#ffb32e",
    );
    c.restore();
  }
  const age = Math.max(0, m.time - m.hero.multiAt);
  if (m.hero.hp > 0 && m.hero.multi >= 2 && age < 1.6) {
    const n = m.hero.multi;
    const caption =
      (["", "", "Двойное", "Тройное", "Четверное", "Пятерное"][n] || "Серия ×" + n) +
      "  ·  +" +
      100 * multiBonus(n) +
      "% XP";
    const phone = phoneLayout(),
      tight = phone || vw < 865 || vh < 510;
    c.save();
    c.globalAlpha = clamp((1.6 - age) * 3, 0, 1);
    c.translate(
      phone ? vw - safe.right - 100 : vw / 2,
      phone ? Math.max(8, safe.top) + 109 : tight ? 134 : 166,
    );
    const scale = calm.matches ? 1 : 1 + 0.16 * Math.sin(clamp(age * 4, 0, 1) * Math.PI);
    c.scale(scale, scale);
    const size = tight ? 13 : 18;
    c.font = size + "px Nunito, sans-serif";
    const w = c.measureText(caption).width + 22;
    box(
      -w / 2,
      -size * 0.85,
      w,
      size * 1.7,
      classic ? 14 : 5,
      classic ? "#132f52f2" : "#37322bf2",
      "#edbb54",
      1.5,
    );
    title(caption, 0, 0, size, "#ffe092", "center", null);
    c.restore();
  }
  if (pointer && !sticks.aim && m.pulse > 0) {
    c.save();
    c.translate(pointer.x, pointer.y);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      path("M11 11L17 17", null, "#161d22", 6);
      path("M11 11L17 17", null, "#ffe052", 3);
    }
    c.restore();
  }
}
