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
  title(a.name, 0, -122, 19, "#ffd26a");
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
  for (const b of blocks) {
    box(b.x, b.y + 7, b.w, b.h, 5, "#968c78");
    box(b.x, b.y, b.w, b.h, 5, "#b6ab93");
    box(b.x + 5, b.y + 4, b.w - 10, 3, 2, "#ffffff32");
  }
  c = main;
}
function archer(a, t) {
  if (classic) return classicArt.archer(a, t);
  const me = a === match.hero,
    col = me ? "#368492" : a.id ? "#be5745" : "#995382";
  c.save();
  c.translate(a.x, a.y);
  c.scale(bodyScale(a), bodyScale(a));
  oval(0, 15, 22, 6, "#29261c33");
  if (a.immune > 0 || a.slow > 0 || a.blood > 0 || a.wardTime > 0)
    oval(0, 0, 28, 28, "#ffffff55", a.blood > 0 ? "#9a3842" : "#fffaf0", 2);
  if (me) path("M-6 -62H6L0 -55Z", col);
  if (a.elite) path("M-9 -62L-5 -58L0 -64L5 -58L9 -62L7 -55H-7Z", "#eabb4b", ink, 1);
  title(a.name, 0, -46, 12, ink, "center", "#e6dfce");
  box(-29, -38, 58, 6, 3, ink);
  box(-28, -37, 56 * clamp(a.hp / a.max, 0, 1), 4, 2, col);
  for (const k of [-1, 1]) box(k * 8 - 5, 5 + k * Math.sin(a.walk) * 2, 10, 13, 4, ink);
  c.rotate(a.aim);
  c.translate(-a.recoil * 25, 0);
  path("M-10 3L-36 14L-29 5L-40 1L-14 -4Z", col);
  oval(0, -3, 20, 20, a.flash > 0 ? "#fffaf0" : col, ink, 3);
  box(-10, -11, 29, 17, 8, ink);
  for (const k of [-2, 9]) box(k, -7, 4, 8, 2, "#fffaf0");
  path("M24 -22L11 0L24 22", null, ink, 1.5);
  path("M24 -22Q45 0 24 22M17 0H43", null, ink, 3.8);
  path("M39 -5L50 0L39 5Z", ink);
  oval(16, 0, 5, 5, col);
  c.restore();
}
function crystal(d, t) {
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
    color = a === match.hero ? ink : "#7e342b";
  c.save();
  c.translate(s.x, s.y);
  c.rotate(Math.atan2(s.dy, s.dx));
  const size = (a.size + 0.14 * (a.giant || 0)) * (s.secondary ? 0.72 : 1);
  c.scale(size, size);
  path("M-34 0H0M-25 0L-34 -6M-25 0L-34 6", null, color, 3.4);
  path("M-6 -6L8 0L-6 6Z", color);
  if (a.fire || a.frost || a.poison) oval(-26, 0, 4, 4, a.fire ? "#e47a36" : a.frost ? "#87d8e6" : "#668c50");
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
  if (classic) return classicArt.hud(m, sticks);
  const a = m.hero,
    small = vw < 865 || vh < 510;
  const ranking = m.list.filter((a) => !a.dragon).sort((a, b) => b.kills - a.kills || b.level - a.level);
  const mid = vw / 2,
    len = small ? Math.min(170, vw * 0.45) : 245;
  if (small) box(mid - len / 2 - 8, 8, len + 16, 64, 7, "#fffaf0db");
  title("Уровень " + a.level, mid, 24, 16, ink, "center", "#e6dfce");
  box(mid - len / 2, 38, len, 7, 4, "#958c77");
  if (a.xp > 0) box(mid - len / 2, 38, (len * a.xp) / a.next, 7, 4, "#368492");
  title(
    Math.ceil(a.hp) + " / " + a.max + " HP" + (a.blood >= 1 ? "  +" + Math.floor(a.blood) : ""),
    mid,
    61,
    13,
    ink,
    "center",
    "#e6dfce",
  );
  if (!small) {
    box(vw - 188, 76, 170, 113, 8, "#fffaf0db");
    const top = ranking.slice(0, 4);
    if (!top.includes(a)) top[3] = a;
    top.forEach((v, i) => {
      const col = v === a ? "#267278" : ink;
      title(
        ranking.indexOf(v) + 1 + ". " + v.name.slice(0, 10),
        vw - 175,
        96 + i * 24,
        14,
        col,
        "left",
        null,
      );
      title(v.kills, vw - 32, 96 + i * 24, 14, col, "right", null);
    });
  } else title("× " + a.kills, vw - 36, 71, 14, ink, "center", "#e6dfce");
  const scale = small ? 0.037 : 0.065,
    mx = 18,
    my = small ? 64 : vh - 124;
  box(mx, my, W * scale, H * scale, 6, "#fffaf0cb");
  for (let y = 0; y < H; y += 20)
    if (!bridgeAt(y))
      for (const side of [0, 1])
        box(mx + (riverX(y, side) - 66) * scale, my + y * scale, 132 * scale, 2, 0, "#ca815a");
  for (const b of blocks) box(mx + b.x * scale, my + b.y * scale, b.w * scale, b.h * scale, 1, "#b6ab93");
  for (const v of m.list)
    if (v.hp > 0) {
      const r = v.dragon ? 4 : v.id ? 2.5 : 4;
      oval(
        mx + v.x * scale,
        my + v.y * scale,
        r,
        r,
        v.dragon ? ink : v === a ? "#368492" : "#be5745",
        v === a ? ink : null,
        1.5,
      );
    }
  if (touch) {
    for (const [side, stick] of Object.entries(sticks)) {
      const x = stick ? stick.x : side === "move" ? 82 : vw - 82,
        y = stick ? stick.y : vh - (m.choices.length && vw <= vh ? 262 : 83);
      oval(x, y, 51, 51, "#152a493d", "#fffa", 3);
      oval(x + (stick?.dx || 0) * 42, y + (stick?.dy || 0) * 42, 22, 22, "#fffd", ink, 2);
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
  for (const f of m.fx) if (f.text) effect(f);
  c.restore();
  hud(m, sticks);
  if (m.hero.hp <= 0 && m.network) {
    box(vw / 2 - 160, vh / 2 - 60, 320, 120, 18, "#112346ee", ink);
    title("Возрождение через " + Math.ceil(m.hero.respawn) + " с", vw / 2, vh / 2 - 17, 21, "#ffe56a");
    title("Тебя сразил " + m.hero.finisher, vw / 2, vh / 2 + 19, 16);
  }
  if (
    m.hero.hp > 0 &&
    m.hero.level >= 15 &&
    Number.isFinite(m.hero.huntTimer) &&
    m.list.some((a) => a.dragon && a.hp > 0)
  ) {
    const timer = Math.max(0, Math.ceil(m.hero.huntTimer));
    title("ОХОТА ДРАКОНОВ  ·  " + timer + " с", vw / 2, 135, 14, timer < 3 ? "#ff7258" : "#ffd170");
  }
  if (m.combo >= 2) {
    c.save();
    c.globalAlpha = Math.min(1, m.comboTime * 3);
    title(
      "СЕРИЯ ×" + m.combo + "  +" + m.comboBonus + "%",
      vw / 2,
      vw < 865 ? 104 : 96,
      (vw < 865 ? 15 : 19) + m.pulse * 36,
      "#ffe24b",
    );
    bar(vw / 2 - 53, vw < 865 ? 117 : 112, 106, 8, m.comboTime / 1.65, "#ffb32e");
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
