"use strict";

const canvas = document.querySelector("#arena");
let c = canvas.getContext("2d"),
  vw,
  vh,
  zoom,
  dpr,
  camX,
  camY;
const ink = "#192844",
  touch = matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0;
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
function rock(x, y, w, h) {
  box(x, y, w, h, 6, "#657a97", "#384762", 3);
  box(x, y, w, h - 12, 6, "#adbed0", "#384762", 2);
  box(x + 3, y + 2, w - 6, 5, 3, "#d4e4ee");
  box(x + 3, y + h - 18, w - 6, 5, 3, "#92a7bd");
  oval(x + w * 0.65, y + 12, 4, 2, "#91a7bc");
  oval(x + w * 0.65 + 6, y + 16, 2, 1.5, "#91a7bc");
  if (Math.random() < 0.54) {
    for (let i = 0; i < 5; i++) {
      const s = rand(4, 9);
      oval(x + 3 + i * 5, y + 5 + Math.sin(i) * 3, s, s * 0.8, "#559d45");
      oval(x + 3 + i * 5, y + 2 + Math.sin(i) * 3, s, s * 0.7, i % 2 ? "#8bcc41" : "#a6da4b");
    }
  }
}
function crate(x, y, w, h) {
  c.save();
  c.translate(x, y);
  c.scale(w / 64, h / 64);
  box(0, 0, 64, 64, 6, "#97522d", "#5f3827", 3);
  box(1, 0, 62, 54, 4, "#f4af4c", "#733920", 2);
  box(8, 7, 48, 40, 2, "#b96131", "#8d4526");
  path("M24 8V47M40 8V47", null, "#884326");
  path("M8 7L56 47M8 47L56 7", null, "#8d4526", 11);
  path("M8 6L56 46M8 46L56 6", null, "#e69942", 7);
  path("M5 3H58", null, "#ffdf84", 3);
  for (const i of [6, 58]) for (const j of [6, 47]) oval(i, j, 2, 2, "#663420");
  c.restore();
}
function pine(x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  oval(8, 0, 41, 17, "#173c4544");
  box(-9, -32, 18, 33, 5, "#894c2b", "#3c3a36", 3);
  for (let i = 0; i < 3; i++) {
    path(
      "M-47 -12Q-24 -41 0 -89Q19 -46 47 -12L25 -15L31 -6L11 -11L0 -3L-14 -11L-28 -7L-24 -15Z",
      ["#117553", "#159357", "#33ad55"][i],
      "#165641",
      3,
    );
    path("M-39 -18L0 -85L-9 -42L-5 -44L-25 -22L-19 -34Z", i === 2 ? "#94d848" : "#4fb941");
    c.translate(0, -29);
    c.scale(0.81, 0.81);
  }
  c.restore();
}
function paintRifts() {
  for (const side of [0, 1]) {
    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    for (const [w, col] of [
      [225, "#745b4877"],
      [203, "#643d36"],
      [185, "#301e34"],
      [158, "#992831"],
      [145, "#ff4916"],
      [127, "#ff8315"],
      [114, "#ffc123"],
    ]) {
      c.beginPath();
      for (let y = -10; y < H + 30; y += 12) c.lineTo(riverX(y, side), y);
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    }
    for (let i = 0; i < 190; i++) {
      const y = rand(0, H),
        x = riverX(y, side) + rand(-50, 50);
      c.save();
      c.translate(x, y);
      c.rotate(rand(-0.48, 0.48));
      oval(0, 0, rand(6, 23), rand(10, 45), pick(["#ff7411", "#ff8d0d", "#ff5d13", "#ffdd4b"]));
      c.restore();
    }
    for (const dir of [-1, 1])
      for (let y = 0; y < H + 25; y += 26) {
        const x = riverX(y, side) + dir * rand(79, 98);
        c.save();
        c.translate(x, y);
        c.scale(dir, 1);
        path("M-13 12L-9 -18L14 -23L22 7L5 24Z", "#3f3143", "#291f37", 3);
        path("M-13 12L-9 -18L14 -23L12 -7L0 6Z", "#685563");
        path("M-14 14L-9 -14L-6 10L4 16Z", "#b63d2b");
        if (Math.random() < 0.54) box(rand(19, 38), -5, rand(5, 14), 7, 3, "#47344a");
        c.restore();
      }
    c.restore();
    for (const y of bridges) {
      c.save();
      c.translate(riverX(y, side), y);
      box(-116, -61, 232, 146, 8, "#411c24aa");
      for (let x = -119; x < 115; x += 22) {
        const h = rand(127, 136);
        box(x, -h / 2, 22, h, 4, pick(["#bd703b", "#d68a46", "#d69a58"]), "#572f2c", 2.5);
        box(x + 3, -h / 2 + 2, 4, h - 4, 2, "#f9b164");
        box(x + 12, rand(-43, 6), 2, rand(17, 45), 1, "#965328");
        for (const y of [-48, 48]) oval(x + 11, y, 3, 3, "#443540");
      }
      for (const dir of [-1, 1]) {
        box(-127, dir * 64 - 6, 254, 12, 4, "#865435", "#412532", 3);
        box(-121, dir * 64 - 5, 242, 3, 1, "#ffc66a");
        for (const x of [-111, 0, 111]) {
          box(x - 11, dir * 65 - 16, 22, 28, 5, "#583745", ink, 2.4);
          box(x - 11, dir * 65 - 17, 22, 17, 5, "#a09285", ink, 2.4);
          box(x - 7, dir * 65 - 14, 14, 5, 2, "#fbd99d");
        }
      }
      c.restore();
    }
  }
  for (const nest of nests) {
    const { x, y } = nest;
    oval(x, y, 131, 123, "#98633677");
    oval(x, y, 112, 107, "#493146", "#322039", 6);
    for (let i = 0; i < 16; i++) {
      c.save();
      c.translate(x, y);
      c.rotate((TAU * i) / 16);
      box(-17, -114, 34, 32, 5, "#645068", "#322138", 3);
      box(-14, -110, 28, 5, 2, "#948198");
      path("M0 -105L4 -98L0 -90L-4 -98Z", "#ff9f31");
      c.restore();
    }
    oval(x, y, 77, 77, "#302238", "#fb7628", 4);
    oval(x, y, 62, 62, "#59334a", "#ffbd50", 2);
  }
}
function animatedRifts(m, visible) {
  for (const side of [0, 1]) {
    for (let i = 0; i < 92; i++) {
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
  const red = a.flash > 0 ? "#fff6b8" : a.color,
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
  const main = c;
  terrain.width = W + 360;
  terrain.height = H + 360;
  c = terrain.getContext("2d");
  c.lineJoin = "round";
  c.translate(180, 180);
  box(-14, 62, W + 28, H + 48, 25, "#54597e", "#444762", 8);
  for (let x = 0; x < W; x += 70) rock(x, H - 28, 70, rand(96, 154));
  box(-12, -12, W + 24, H + 36, 23, "#458948", "#2e694d", 5);
  box(-12, -12, W + 24, H + 24, 22, "#b5df53");
  box(0, 0, W, H, 16, "#8dd354");
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  for (let x = 0; x < W; x += 80)
    for (let y = 0; y < H; y += 80) {
      if ((x + y) % 160 === 0) box(x, y, 80, 80, 0, "#b9ec691f");
    }
  for (let i = 0; i < 235; i++)
    oval(rand(0, W), rand(0, H), rand(18, 115), rand(12, 48), pick(["#bde86930", "#6dc15038"]));
  for (let i = 0; i < 2450; i++) {
    const x = rand(0, W),
      y = rand(0, H);
    c.save();
    c.translate(x, y);
    if (i % 11 === 0) {
      oval(0, 0, 5, 3, "#63a843");
      oval(-1, -2, 4, 2.5, "#fff99a");
      oval(6, 1, 2, 1.6, "#fffcd6");
    } else if (i % 4 === 0) {
      path("M-6 2l-3-7 6 4 2-8 2 8 7-5-4 8Z", pick(["#70bd44", "#b0df4d", "#6cba44"]));
    } else {
      oval(0, 0, rand(2, 5), rand(1, 2.5), pick(["#a6de57", "#79c44d", "#b6e663"]));
    }
    c.restore();
  }
  c.restore();
  for (let x = 0; x < W + 60; x += 57) {
    pine(x, rand(-30, 8), rand(0.7, 1.3));
    if (x % 420 < 125) pine(x, H + rand(89, 130), rand(0.6, 0.9));
  }
  for (let y = 0; y < H + 120; y += 65) {
    pine(-40, y, rand(0.88, 1.32));
    pine(W + 44, y, rand(0.9, 1.25));
  }
  // Distinct ground colors and broken stone paths identify the three lairs.
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  for (const [i, nest] of nests.entries()) {
    const shade = c.createRadialGradient(nest.x, nest.y, 68, nest.x, nest.y, 420);
    shade.addColorStop(0, ["#dd8232dd", "#934cacdf", "#46accbdd"][i]);
    shade.addColorStop(1, "#90552900");
    c.fillStyle = shade;
    c.fillRect(nest.x - 420, nest.y - 420, 840, 840);
    for (let n = 0; n < 75; n++) {
      const radius = rand(120, 270),
        theta = rand(0, TAU);
      const x = nest.x + Math.cos(theta) * radius,
        y = nest.y + Math.sin(theta) * radius;
      if (!blocks.some((b) => overlap(x, y, 16, b))) {
        c.save();
        c.translate(x, y);
        c.rotate(rand(-0.32, 0.32));
        box(-10, -6, rand(14, 32), rand(9, 17), 4, "#352b3644");
        box(-9, -7, rand(14, 26), rand(8, 13), 4, "#fff1c455");
        c.restore();
      }
    }
  }
  c.restore();
  paintRifts();
  for (const b of blocks) {
    box(b.x + 5, b.y + 7, b.w + 6, b.h + 7, 10, "#30603d4a");
  }
  for (const { x, y, w, h, crate: isBox } of blocks) {
    if (isBox) crate(x, y - 5, w, h);
    else {
      const cols = Math.round(w / 60),
        rows = Math.round(h / 60);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          rock(x + (i * w) / cols, y + (j * h) / rows - 11, w / cols, h / rows + 9);
    }
  }
  c = main;
}
function archer(a, t) {
  const hero = a === match.hero,
    dir = Math.cos(a.aim) < 0 ? -1 : 1;
  c.save();
  c.translate(a.x, a.y);
  c.scale(bodyScale(a), bodyScale(a));
  const kick = Math.max(0, a.flash) / 0.12;
  c.scale(1 + kick * 0.15, 1 - kick * 0.17);
  oval(0, 12, 24, 10, "#23493260");
  if (a.immune > 0) oval(0, -6, 32, 32, "#b5ffff55", "#ebffff", 2);
  if (a.slow > 0) oval(0, 11, 23, 10, "#6deaffaa", "#d3fffd");
  if (hero && a === match.hero) {
    path("M-8 -63L0 -54L8 -63Z", "#ffda3b", ink, 2.4);
  }
  c.save();
  c.scale(dir, 1);
  const step = Math.sin(a.walk) * 3;
  for (const side of [-1, 1]) box(-5 + side * (8 + step), 5 - side * step, 11, 12, 5, "#733e2d", ink, 2.6);
  c.translate(0, -Math.abs(step) * 0.63);
  const color = a.flash > 0 ? "white" : a.color;
  c.save();
  c.translate(-8, -6);
  c.rotate(Math.sin(8 * t + a.id) * 0.13);
  path("M0 -3L-30 6L-23 10L-27 16L4 6Z", color, ink, 2.4);
  c.restore();
  box(-13, -12, 28, 23, 8, "#66412e", ink, 3);
  path("M-11 0H13", null, "#e49835", 3);
  box(0, -3, 6, 6, 1, "#ffdb3d", ink, 1.5);
  path("M-19 -13L-29 -27Q-20 -25 -11 -31C6 -44 24 -29 23 -10Q23 1 4 0Q-20 1 -19 -13Z", color, ink, 3);
  path("M-18 -14Q-9 -29 9 -34Q-2 -34 -13 -27Z", "#ffffff66");
  path("M-17 -13Q-7 -4 15 -4Q0 3 -13 -2Z", "#0004");
  path("M-9 -10Q-1 -26 11 -23Q23 -22 22 -12Q19 -3 1 -5Q-10 -5 -9 -10Z", "#121d37", ink);
  path("M-2 -17L6 -13Q1 -7 -2 -17M13 -13L19 -17Q19 -10 13 -13", "#ffe958");
  if (hero) path("M-14 -14Q-25 -28 -17 -34Q-10 -30 -14 -14Z", "#ffdb37", "#773d20", 1.3);
  c.restore();
  c.save();
  c.translate(0, -3);
  c.rotate(a.aim);
  c.translate(-a.recoil * 82, 0);
  path("M17 -24L7 0L17 24", null, ink, 1.6);
  path("M17 -24Q42 0 17 24", null, ink, 7);
  path("M17 -24Q42 0 17 24", null, "#f7ac39", 3.5);
  path("M7 0H35", null, ink, 3);
  path("M33 -4L43 0L33 4Z", "white", ink, 1.6);
  oval(25, 2, 5, 5, "#b66438", ink, 2.3);
  c.restore();
  if (a.elite) path("M-12 -70L-16 -84L-6 -77L0 -88L7 -77L16 -84L12 -70Z", "#ffcf26", ink, 2);
  if (a.wardTime > 0) oval(0, -6, 32, 32, "#ffffff33", "#ffda57", 3);
  title(
    a.name + (a.level >= 3 ? " · " + a.level : ""),
    0,
    hero ? -81 : -60,
    Math.max(10, 16 / bodyScale(a)),
    hero ? (a === match.hero ? "#ffed86" : "#a1faff") : "white",
  );
  const y = hero ? -73 : -52;
  bar(-30, y, 60, 10, Math.max(a.trail, a.hp) / a.max, "#fff4c0");
  if (a.hp > 0) box(-27.5, y + 2.5, (55 * a.hp) / a.max, 5, 3, hero ? "#61f777" : "#ff5667");
  c.restore();
}
function crystal(d, t) {
  c.save();
  c.translate(d.x, d.y);
  oval(0, 7, 9, 4, "#375e6c45");
  c.translate(0, Math.sin(t * 3 + d.phase) * 2 - 3);
  if (d.type === "heart") {
    path("M0 10C-22 -3 -7 -17 0 -8C8 -17 21 -3 0 10Z", "#ff3856", "#a03449", 2);
    path("M-4 -1H4M0 -5V3", null, "white", 2.5);
  } else {
    oval(0, 0, 14, 14, "#eefffc38");
    path("M0 -13L9 -2L0 11L-9 -2Z", "#00eeff", "#116195", 2);
    path("M-8 -2H8L0 10Z", "#158dff");
    path("M0 -11V-2H-7Z", "white");
    path("M0 -2H-8L0 9Z", "#65fcff");
  }
  c.restore();
}
function arrow(s) {
  const a = s.owner;
  const col =
    a !== match.hero && !a.id
      ? "#ff4a99"
      : a.fire
        ? "#ff5e20"
        : a.frost
          ? "#c5ffff"
          : a.poison
            ? "#55ee44"
            : a.id
              ? "#ff5257"
              : "#ffdd2e";
  c.save();
  c.translate(s.x, s.y);
  c.rotate(Math.atan2(s.dy, s.dx));
  const size = a.size * (s.secondary ? 0.84 : 1);
  c.scale(size, size);
  c.globalAlpha = 0.4;
  path("M-3 -5L-68 0L-3 5Z", col);
  c.globalAlpha = 1;
  path("M-29 0H0", null, ink, 5);
  path("M-29 0H0", null, col, 2.5);
  path("M-5 -5L7 0L-5 5Z", "white", ink);
  path("M-19 0L-26 -5H-34L-30 0L-34 5H-26Z", col, ink, 1.7);
  c.restore();
}
function resize() {
  vw = innerWidth;
  vh = innerHeight;
  dpr = Math.min(devicePixelRatio, 2);
  canvas.width = vw * dpr;
  canvas.height = vh * dpr;
  zoom = clamp(Math.min(vw / 1160, vh / 740), 0.65, 1.65);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.lineJoin = "round";
  c.lineCap = "round";
}
function camera(a) {
  camX = clamp(a.x - vw / zoom / 2, -125, Math.max(-125, W - vw / zoom + 125));
  camY = clamp(a.y - vh / zoom / 2, -120, Math.max(-120, H - vh / zoom + 125));
}
function hud(m, sticks) {
  const a = m.hero,
    small = vw < 865 || vh < 510;
  const ranking = m.list.filter((a) => !a.dragon).sort((a, b) => b.kills - a.kills || b.level - a.level);
  const panel = "#122d50d9",
    mid = vw / 2;
  const len = small ? Math.min(182, vw * 0.45) : 268;
  box(mid - len / 2 - 9, 12, len + 18, 57, 17, panel, ink);
  title("Ур. " + a.level, mid - len / 2 + 6, 30, 16, "#69efff", "left");
  title(a.xp + " / " + a.next + " XP", mid + len / 2 - 6, 30, 14, "white", "right");
  bar(mid - len / 2, 44, len, 16, a.xp / a.next, "#21dfff");
  const boardX = vw - 194;
  if (!small) {
    box(boardX, 15, 178, 143, 17, panel, ink);
    title(
      m.network ? "Онлайн " + m.list.filter((v) => !v.id).length + " / 14" : "Лидеры арены",
      boardX + 89,
      37,
      17,
      "#ffdc57",
    );
    const top = ranking.slice(0, 4);
    if (!top.includes(a)) top[3] = a;
    top.forEach((v, i) => {
      const y = 66 + i * 24,
        col = v === a ? "#ffe96b" : v.id ? "white" : "#8dfdff";
      title(ranking.indexOf(v) + 1 + ".", boardX + 15, y, 15, col, "left");
      title(v.name.slice(0, 11), boardX + 43, y, 15, col, "left");
      title(v.kills, boardX + 157, y, 16, col);
    });
  } else {
    box(vw - 78, 15, 69, 46, 15, panel, ink);
    title("× " + a.kills, vw - 44, 38, 16, "#ffdc57");
  }
  const scale = small ? 0.043 : 0.071,
    mx = small ? 12 : 19,
    my = small ? 78 : vh - 134;
  box(mx, my, W * scale, H * scale, 10, panel, ink);
  for (let y = 0; y < H; y += 18)
    for (const side of [0, 1])
      box(
        mx + (riverX(y, side) - 66) * scale,
        my + y * scale,
        132 * scale,
        2,
        0,
        bridgeAt(y) ? "#f4b372" : "#f75c1f",
      );
  for (const b of blocks) box(mx + b.x * scale, my + b.y * scale, b.w * scale, b.h * scale, 1, "#97bace66");
  for (const v of m.list)
    if (v.hp > 0)
      oval(
        mx + v.x * scale,
        my + v.y * scale,
        v.dragon ? 5 : v.id ? 2.5 : 4,
        v.dragon ? 5 : v.id ? 2.5 : 4,
        v.dragon ? "#fe9a17" : v.id ? "#ff6862" : v === a ? "#fff" : "#59ecff",
        v.dragon ? "#631827" : v === a ? "#ffe327" : null,
        2,
      );
  if (!small) {
    const hx = touch ? 179 : 94,
      hy = 39;
    box(hx - (touch ? 97 : 10), hy - 20, 194, 41, 14, panel, ink);
    const x = touch ? hx - 86 : hx;
    bar(x, hy - 10, 174, 21, a.hp / a.max, a.hp / a.max > 0.3 ? "#43dc6b" : "#ff5152");
    title(Math.ceil(a.hp) + " / " + a.max, x + 87, hy, 14);
  }
  if (small) {
    const hw = Math.min(138, vw * 0.39);
    bar(mid - hw / 2, 71, hw, 13, a.hp / a.max, a.hp / a.max > 0.3 ? "#43dc6b" : "#ff5152");
  }
  if (touch) {
    for (const [side, stick] of Object.entries(sticks)) {
      const x = stick ? stick.x : side === "move" ? 82 : vw - 82,
        y = stick ? stick.y : vh - (m.choices.length && vw <= vh ? 211 : 83);
      oval(x, y, 51, 51, "#152a493d", "#fffa", 3);
      oval(x + (stick?.dx || 0) * 42, y + (stick?.dy || 0) * 42, 22, 22, "#fffd", ink, 2);
    }
  }
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function companions(m, a = m.hero) {
  if (a.hp <= 0) return;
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
  c.fillStyle = "#67d5f9";
  c.fillRect(0, 0, vw, vh);
  c.save();
  c.scale(zoom, zoom);
  const shake = calm.matches ? 0 : m.shake;
  c.translate(-camX + rand(-shake, shake), -camY + rand(-shake, shake));
  c.drawImage(terrain, -180, -180);
  const visible = (p, pad) =>
    p.x > camX - pad && p.y > camY - pad && p.x < camX + vw / zoom + pad && p.y < camY + vh / zoom + pad;
  animatedRifts(m, visible);
  for (const d of m.drops) if (visible(d, 22)) crystal(d, m.time);
  for (const d of m.list)
    if (d.dragon && d.hp <= 0 && visible(d, 130)) {
      title("Возрождение · " + Math.ceil(d.respawn) + " с", d.x, d.y, 15, "#ffe7bb");
    }
  for (const a of m.list)
    if (a.hp > 0 && visible(a, 150)) {
      if (a.dragon) dragon(a, m.time);
      else {
        if (!a.id) companions(m, a);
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
      c.strokeStyle = p.lap ? "#ffe57790" : "#ac51ffb0";
      c.lineWidth = 7;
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
  if (m.hero.level >= 15 && m.list.some((a) => a.dragon && a.hp > 0)) {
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
  if (pointer && !sticks.aim) {
    c.save();
    c.translate(pointer.x, pointer.y);
    oval(0, 0, 3, 3, "white", ink, 1.5);
    c.rotate(m.pulse > 0 ? Math.PI / 4 : 0);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      const line = m.pulse > 0 ? "M6 0H19" : "M7 0H14";
      path(line, null, ink, 5);
      path(line, null, m.pulse > 0 ? "#ffe13a" : "white", 2.5);
    }
    c.restore();
  }
}
